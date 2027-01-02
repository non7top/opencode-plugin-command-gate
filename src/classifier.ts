export const MAX_COMMAND = 2000;

// phrased as one question: models continued a few-shot "Command:/Answer:" list instead of stopping
export function prompt(command: string): string {
  return `Does this shell command only read information, or build and test a project, without changing anything else?
SAFE means yes. RISKY means it deletes, writes, installs, uses the network or sudo, or changes git, processes or services.
If SAFE, reply with the single word SAFE and nothing else: no colon, no explanation.
Only if RISKY, reply RISKY: and what the command would do, in under 12 words.

Shell command: ${JSON.stringify(command)}

Reply:`;
}

/** Anything but a bare SAFE counts as risky. */
export function isSafe(answer: string): boolean {
  const text = answer.replace(/<think>[\s\S]*?<\/think>/g, "");
  return /^\s*["'*`]*SAFE["'*`.]*\s*$/i.test(text);
}

const MAX_REASON = 100;

// model output shown to the user: one short printable line
export function reasonOf(answer: string): string {
  const text = answer.replace(/<think>[\s\S]*?<\/think>/g, "");
  const found = text.match(/RISKY\W+([^\n]*)/i)?.[1] ?? "";
  return found.replace(/[\p{Cc}\p{Cf}]/gu, "").trim().slice(0, MAX_REASON);
}

export function parseModel(value: string): { providerID: string; id: string } | undefined {
  const slash = value.indexOf("/");
  if (slash < 1 || slash === value.length - 1) return undefined;
  return { providerID: value.slice(0, slash), id: value.slice(slash + 1) };
}

export type Generate = (model: { providerID: string; id: string }, prompt: string) => Promise<string>;

/** Returns why the command needs approval, or undefined to leave it allowed. */
export function classifier(generate: Generate, timeoutMs: number, cacheSize = 500) {
  const cache = new Map<string, { safe: boolean; reason: string }>();
  return async (model: string, command: string): Promise<string | undefined> => {
    if (model === "off") return undefined;
    const ref = parseModel(model);
    if (!ref) return "no classifier model picked, run /gate-model";
    if (command.length > MAX_COMMAND) return "command too long to classify";

    const key = `${model}\n${command}`;
    let verdict = cache.get(key);
    let took = "cached";
    if (verdict !== undefined) {
      // Map keeps insertion order: reinserting on a hit makes the first key the least recently used
      cache.delete(key);
    } else {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const start = performance.now();
      try {
        const answer = await Promise.race([
          generate(ref, prompt(command)),
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error(`timed out after ${timeoutMs} ms`)), timeoutMs);
          }),
        ]);
        took = `${((performance.now() - start) / 1000).toFixed(1)} s`;
        verdict = { safe: isSafe(answer), reason: reasonOf(answer) };
      } catch (error) {
        return `classifier failed: ${error instanceof Error ? error.message : String(error)}`;
      } finally {
        clearTimeout(timer);
      }
      if (cache.size >= cacheSize) cache.delete(cache.keys().next().value!);
    }
    cache.set(key, verdict);
    if (verdict.safe) return undefined;
    return verdict.reason ? `${verdict.reason} (says ${model}, ${took})` : `classified risky by ${model} (${took})`;
  };
}
