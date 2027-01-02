# opencode-plugin-command-gate

OpenCode v2 plugin. A small model labels each shell command SAFE or RISKY, and risky ones go through the normal permission prompt, with the model's short reason shown beside it in the TUI.

## Behaviour

- Only commands your permission rules would `allow` are classified. The plugin can turn `allow` into `ask`, never the reverse. Rules that already say `ask` or `deny` are untouched.
- It also asks when it cannot decide: no model picked, model error, timeout, command over 2000 characters, or any answer other than `SAFE`.
- Not tested: a saved "always" approval probably does not stop the gate from asking again for a risky command.
- `--auto` approves every `ask`, so the gate has no effect with it. `opencode run` without it rejects them.

The reason is the model's own words, cut to one line: a hint, not a fact. It comes with the time the model took, or `cached`.

A model can be wrong or be talked into a wrong answer. This is a safety net, not a sandbox: keep `deny` rules for things that must never run.

## Setup

Add the package to `~/.config/opencode/opencode.json`, and to `~/.config/opencode/cli.json` for the model picker:

```json
{ "plugins": ["opencode-plugin-command-gate@latest"] }
```

Then run `/gate-model` in the TUI and pick a model, or `Off`.

Options, in the object form of the plugin entry: `model` (`providerID/modelID`, used until one is picked), `timeoutMs` (default 45000), `temperature` (default 0; `null` leaves the provider's default, for models that reject the parameter) and `thinking` (`false` asks a reasoning model not to think, by sending `reasoning_effort: "none"`; by default the model decides). Both are sent through a `command-gate` variant that the plugin adds to the chosen model.

For `thinking: false`, pick the model with care: it makes some models much faster at no cost and others far less safe (see below).

From a checkout instead: run `make build` and use the checkout's path as the plugin entry.

## Models

Tested in LM Studio on 192 commands the prompt was not chosen on (84 safe, 108 risky), three runs each:

| model | `thinking` | risky passed | safe allowed | median |
|---|---|---|---|---|
| `nemotron-3.5-bolt-e4b` | `false` | 6 of 324 | 240 of 252 | 0.65 s |
| `nemotron-3-nano-4b` | default | 3 of 324 | 240 of 252 | 2.6 s |

- Bolt E4B is the fast choice, Nano 4B the careful one.
- Neither catches everything. Of 99 ways to write a git command that discards work, Bolt passed 8 and Nano 5, mostly forms of `git checkout` and `git restore`.
- Do not turn thinking off for Nano 4B: it then passed 62 of those 99.
- Give a thinking model a context of 8192 or more. With too little it returns no answer, and you get a prompt.
- A hosted classifier receives every command it checks.

## Testing

```
make test
make e2e
```

`make e2e` runs a real opencode with a fake model server: safe commands run, risky ones are rejected, and `/gate-model` saves a choice.
