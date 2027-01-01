import type { Plugin } from "@opencode/plugin";
import { classifier, parseModel } from "./classifier.js";
import { Gate } from "./rpc.js";

const VARIANT = "command-gate";

const plugin: Plugin.Plugin = {
  id: "command-gate",
  async setup(ctx) {
    const options = ctx.options as { model?: string; timeoutMs?: number; temperature?: number | null; thinking?: boolean };
    const temperature = options.temperature === undefined ? 0 : options.temperature;
    const body = {
      ...(temperature !== null && { temperature }),
      ...(options.thinking === false && { reasoning_effort: "none" }),
    };
    const variantNeeded = Object.keys(body).length > 0;
    const current = async () => {
      const stored = await ctx.storage.get("model");
      return typeof stored === "string" && stored ? stored : (options.model ?? "");
    };

    // generate.text takes no request parameters, so they travel as a variant of the classifier model
    let target = parseModel(await current());
    const transform = !variantNeeded
        ? undefined
        : await ctx.model.transform((editor) => {
            if (!target || !editor.get(target.providerID, target.id)) return;
            editor.update(target.providerID, target.id, (model) => {
              const variant = { id: VARIANT, body } as unknown as NonNullable<typeof model.variants>[number];
              model.variants = [...(model.variants ?? []).filter((item) => item.id !== VARIANT), variant];
            });
          });

    const classify = classifier(async (model, prompt) => {
      if (!variantNeeded) return (await ctx.experimental.generate.text({ model, prompt })).text;
      if (model.providerID !== target?.providerID || model.id !== target.id) {
        target = model;
        await ctx.model.reload();
      }
      return (await ctx.experimental.generate.text({ model: { ...model, variant: VARIANT }, prompt })).text;
    }, options.timeoutMs ?? 45_000);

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
      await transform?.dispose();
    };
  },
};

export default plugin;
