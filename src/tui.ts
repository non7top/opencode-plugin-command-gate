import type { Plugin } from "@opencode/plugin/tui";
import { Gate } from "./rpc.js";

const plugin: Plugin.Definition = {
  id: "command-gate",
  setup(context) {
    const options = () => {
      const location = context.location ?? context.data.location.default();
      return { location: { directory: location.directory } };
    };

    async function pick() {
      const location = context.location ?? context.data.location.default();
      const gate = context.client.rpc(Gate);
      await context.data.location.model.sync(location);
      const { model: current } = (await gate.get({}, options())) as { model: string };
      const models = context.data.location.model.list(location) ?? [];

      const model = await context.ui.dialog.select({
        title: "Command gate classifier",
        current,
        options: [
          { title: "Off", value: "off", description: "do not classify commands" },
          ...models.map((item) => ({
            title: item.name,
            value: `${item.providerID}/${item.id}`,
            category: item.providerID,
          })),
        ],
      });
      if (model === undefined) return;
      await gate.set({ model }, options());
      context.ui.toast.show({ message: `Command gate: ${model}`, variant: "success" });
    }

    // the permission dialog does not draw a plugin's message
    const prefix = "command-gate: ";
    const stop = context.data.on("permission.asked", ({ data }) => {
      if (!data.message?.startsWith(prefix)) return;
      const message = data.message.slice(prefix.length);
      context.ui.toast.show({ title: "Command gate", message, variant: "warning", duration: 30_000, sessionID: data.sessionID });
    });

    context.keymap.layer(() => ({
      mode: "global",
      commands: [
        {
          id: "command-gate.model",
          title: "Pick command gate model",
          palette: true,
          slash: { name: "gate-model" },
          bind: false,
          run: () =>
            pick().catch((error: unknown) =>
              context.ui.toast.show({ message: `Command gate: ${String(error)}`, variant: "error" }),
            ),
        },
      ],
    }));

    return stop;
  },
};

export default plugin;
