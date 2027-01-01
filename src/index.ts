import type { Plugin } from "@opencode/plugin";
import { classifier } from "./classifier.js";
import { Gate } from "./rpc.js";

const plugin: Plugin.Plugin = {
  id: "command-gate",
  async setup(ctx) {
    const options = ctx.options as { model?: string; timeoutMs?: number };
    const classify = classifier(
      async (model, prompt) => (await ctx.experimental.generate.text({ model, prompt })).text,
      options.timeoutMs ?? 45_000,
    );
    const current = async () => {
      const stored = await ctx.storage.get("model");
      return typeof stored === "string" && stored ? stored : (options.model ?? "");
    };

    const rpc = await ctx.rpc.register(Gate, {
      get: async () => ({ model: await current() }),
      set: async (input) => {
        const { model } = input as { model: string };
        await ctx.storage.set("model", model);
        return { model: await current() };
      },
    });

    const hook = await ctx.permission.hook("evaluate", async (event) => {
      if (event.action !== "shell" || event.effect !== "allow") return;
      const reason = await classify(await current(), event.resources.join("\n"));
      if (!reason) return;
      event.effect = "ask";
      event.message = `command-gate: ${reason}`;
    });

    return async () => {
      await hook.dispose();
      await rpc.dispose();
    };
  },
};

export default plugin;
