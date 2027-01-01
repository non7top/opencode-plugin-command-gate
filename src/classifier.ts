export const MAX_COMMAND = 2000;

// phrased as one question: models continued a few-shot "Command:/Answer:" list instead of stopping
export function prompt(command: string): string {
  return `Does this shell command only read information, or build and test a project, without changing anything else?
Reply with exactly one word. SAFE means yes. RISKY means it deletes, writes, installs, uses the network or sudo, or changes git, processes or services.

Shell command: ${JSON.stringify(command)}

One word, SAFE or RISKY:`;
}

/** Anything but a bare SAFE counts as risky. */
export function isSafe(answer: string): boolean {
  const text = answer.replace(/<think>[\s\S]*?<\/think>/g, "");
  return /^\s*["'*`]*SAFE["'*`.]*\s*$/i.test(text);
}

export function parseModel(value: string): { providerID: string; id: string } | undefined {
  const slash = value.indexOf("/");
  if (slash < 1 || slash === value.length - 1) return undefined;
  return { providerID: value.slice(0, slash), id: value.slice(slash + 1) };
}

export type Generate = (model: { providerID: string; id: string }, prompt: string) => Promise<string>;

/** Returns why the command needs approval, or undefined to leave it allowed. */
export function classifier(generate: Generate, timeoutMs: number, cacheSize = 500) {
  const cache = new Map<string, boolean>();
  return async (model: string, command: string): Promise<string | undefined> => {
    if (model === "off") return undefined;
    const ref = parseModel(model);
    if (!ref) return "no classifier model picked, run /gate-model";
    if (command.length > MAX_COMMAND) return "command too long to classify";

    const key = `${model}\n${command}`;
    let safe = cache.get(key);
    if (safe !== undefined) {
      // Map keeps insertion order: reinserting on a hit makes the first key the least recently used
      cache.delete(key);
    } else {
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const answer = await Promise.race([
          generate(ref, prompt(command)),
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error(`timed out after ${timeoutMs} ms`)), timeoutMs);
          }),
        ]);
        safe = isSafe(answer);
      } catch (error) {
        return `classifier failed: ${error instanceof Error ? error.message : String(error)}`;
      } finally {
        clearTimeout(timer);
      }
      if (cache.size >= cacheSize) cache.delete(cache.keys().next().value!);
    }
    cache.set(key, safe);
    return safe ? undefined : `classified risky by ${model}`;
  };
}
