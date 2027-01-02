import type { Rpc } from "@opencode/schema/rpc";

const state = {
  type: "object",
  properties: { model: { type: "string" } },
  required: ["model"],
  additionalProperties: false,
} as const;

/** "" means none picked, "off" disables the gate, otherwise "providerID/modelID". */
export const Gate = {
  id: "command-gate",
  methods: {
    get: { input: { type: "object", additionalProperties: false }, output: state },
    set: { input: state, output: state },
  },
  events: {},
} as const satisfies Rpc.PortableDefinition;
