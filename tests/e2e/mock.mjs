// Fake OpenAI-compatible server: "m" asks for the shell command in RUN<<...>>, "gate" classifies.
import { createServer } from "node:http";

createServer((req, res) => {
  let body = "";
  req.on("data", (chunk) => (body += chunk));
  req.on("end", () => {
    const request = body ? JSON.parse(body) : {};
    const text = (message) =>
      typeof message?.content === "string" ? message.content : (message?.content ?? []).map((part) => part.text ?? "").join("");
    const messages = request.messages ?? [];
    const user = text(messages.findLast((message) => message.role === "user"));
    const command = user.match(/RUN<<([\s\S]*?)>>/)?.[1];
    let delta = { content: "done" };
    if (request.model === "gate") {
      // without the configured parameters nothing is SAFE, so the "ran" case fails
      const configured = request.temperature === 0 && request.reasoning_effort === "none";
      delta = { content: configured && user.includes('Shell command: "ls -la"') ? "SAFE" : "RISKY: deletes the victim file" };
    } else if (command && messages.at(-1).role === "user" && request.tools?.some((tool) => tool.function.name === "shell")) {
      const call = { name: "shell", arguments: JSON.stringify({ command, description: "test" }) };
      delta = { tool_calls: [{ index: 0, id: "call_1", type: "function", function: call }] };
    }
    res.writeHead(200, { "content-type": "text/event-stream" });
    const send = (choice) =>
      res.write(`data: ${JSON.stringify({ id: "x", object: "chat.completion.chunk", created: 0, model: request.model, choices: [{ index: 0, ...choice }] })}\n\n`);
    send({ delta: { role: "assistant", ...delta }, finish_reason: null });
    send({ delta: {}, finish_reason: delta.tool_calls ? "tool_calls" : "stop" });
    res.end("data: [DONE]\n\n");
  });
}).listen(18765, "127.0.0.1");
