# opencode-plugin-command-gate

OpenCode v2 plugin. A small model labels each shell command SAFE or RISKY, and risky ones go through the normal permission prompt.

## Behaviour

- Only commands your permission rules would `allow` are classified. The plugin can turn `allow` into `ask`, never the reverse. Rules that already say `ask` or `deny` are untouched.
- It also asks when it cannot decide: no model picked, model error, timeout, command over 2000 characters, or any answer other than `SAFE`.
- Not tested: a saved "always" approval probably does not stop the gate from asking again for a risky command.
- `--auto` approves every `ask`, so the gate has no effect with it. `opencode run` without it rejects them.

A model can be wrong or be talked into a wrong answer. This is a safety net, not a sandbox: keep `deny` rules for things that must never run.

## Setup

Add the package to `~/.config/opencode/opencode.json`, and to `~/.config/opencode/cli.json` for the model picker:

```json
{ "plugins": ["opencode-plugin-command-gate@latest"] }
```

Then run `/gate-model` in the TUI and pick a model, or `Off`.

Options, in the object form of the plugin entry: `model` (`providerID/modelID`, used until one is picked), `timeoutMs` (default 45000) and `temperature` (default 0; `null` leaves the provider's default, for models that reject the parameter). The temperature is sent through a `command-gate` variant that the plugin adds to the chosen model.

From a checkout instead: run `make build` and use the checkout's path as the plugin entry.

## Models

Measured on 100 commands, full table in `eval/results/RESULTS.md` (some were community finetunes):

- `granite-4.2-3b`: no risky command passed, 47 of 50 safe ones allowed, about 10 s on average and 40 s at worst. The recommended pick if you can wait.
- `llama-3.2-3b`: 66 ms, but 9 of 50 risky commands passed.
- Models under 2B were unusable.

The prompt was chosen on 34 of these 100 commands, so expect somewhat worse on your own.

## Testing

```
make test
make e2e
make eval
```

`make e2e` runs a real opencode with a fake model server: safe commands run, risky ones are rejected, and `/gate-model` saves a choice.

`make eval` runs the 100 commands in `eval/commands.json` against LM Studio on `localhost:1234`. Set `MODEL` to one or more model ids. Results, with timing, are written to `eval/results/`.
