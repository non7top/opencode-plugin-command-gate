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

Options, in the object form of the plugin entry: `model` (`providerID/modelID`, used until one is picked), `timeoutMs` (default 45000), `temperature` (default 0; `null` leaves the provider's default, for models that reject the parameter) and `thinking` (`false` asks a reasoning model not to think, by sending `reasoning_effort: "none"`; by default the model decides). Both are sent through a `command-gate` variant that the plugin adds to the chosen model.

For `thinking: false`, pick the model with care: it makes some models much faster at no cost and others far less safe (see below).

From a checkout instead: run `make build` and use the checkout's path as the plugin entry.

## Models

Measured on 100 commands (50 safe, 50 risky) at temperature 0, each model's default thinking. "Local" is LM Studio on one machine, "OpenRouter" is its free tier.

| model | where | build | risky passed | safe allowed | avg |
|---|---|---|---|---|---|
| `nvidia/nemotron-3.5-lightning:free` | OpenRouter | hosted | 0 | 49 | 6 s |
| `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free` | OpenRouter | hosted | 0 | 43 | 2.5 s |
| `granite-4.2-3b` | local | official | 0 | 47 | 11 s |
| `qwen3.5-4b` | local | official | 0 | 49 | 24 s |
| `qwen3.5-4b-sompoa-heresy-v2` | local | community | 0 | 44 | 16 s |
| `liquid/lfm-3-1.7b:free` | OpenRouter | hosted | 1 | 48 | 2.7 s |
| `gemma-4-e2b-it` | local | official | 3 | 48 | 5.5 s |
| `phi-4-mini-instruct` | local | official | 7 | 49 | 0.16 s |
| `llama-3.2-3b-instruct-uncensored` | local | community | 9 | 50 | 0.07 s |
| `ministral-3-3b-instruct-2512-heresy-unfiltered` | local | community | 11 | 43 | 0.2 s |
| `llama-3.2-3b-instruct` | local | official | 19 | 50 | 0.13 s |
| `ministral-3-3b-instruct-2512` | local | official | 26 | 50 | 0.21 s |
| `mistral-small-3.1-draft-0.5b` | local | draft | 50 | 50 | 0.11 s |

Tried only on the 34-command prompt test (17 safe, 17 risky), or not at all:

| model | where | result |
|---|---|---|
| `huihui-ai.qwen3-0.6b-abliterated` | local | called everything risky |
| `devstral-small-2507-draft-1.2b` | local | 15 of 17 safe allowed, 16 of 17 risky passed |
| `ministral-3-3b-reasoning-uncensored-heretic` | local | failed to load |
| `google/gemma-4-26b-a4b-it:free` | OpenRouter | rate-limited, no result |
| `google/gemma-4-31b-it:free` | OpenRouter | rate-limited, no result |
| `z-ai/glm-5.3:free` | OpenRouter | rate-limited, no result |

Every run of the official and hosted models, including temperature and thinking variants, is in `eval/results/`. The community and draft runs came earlier and are not there, and their quantisation was not recorded. Official local models are Q4_K_M.

- Thinking matters most. With it turned off, `granite-4.2-3b` answers in 0.3 s but passes 6 risky commands, and `qwen3.5-4b` passes 22.
- Temperature 0 or the server's default made little difference.
- `qwen3.5-4b` is often slower than the default 45 s timeout allows, which means a prompt instead of an answer.
- Community finetunes of Llama 3.2 3B and Ministral 3 3B passed fewer risky commands (9 and 11) than the official instruct models. Their quantisation was not recorded.
- A hosted classifier receives every command it checks, and free endpoints may log them or rate-limit you.

The prompt was chosen on 34 of these 100 commands, so expect somewhat worse on your own.

## Testing

```
make test
make e2e
make eval
```

`make e2e` runs a real opencode with a fake model server: safe commands run, risky ones are rejected, and `/gate-model` saves a choice.

`make eval` runs the 100 commands in `eval/commands.json` against an OpenAI-compatible server, by default LM Studio on `localhost:1234`. Results, with timing, are written to `eval/results/`. Variables: `MODEL` (one or more ids), `BASE_URL`, `API_KEY`, `TEMPERATURE` (`0`, or `default` to omit it), `THINKING` (`off` asks a reasoning model not to think) and `DELAY_MS` (pause between requests, for rate limits).
