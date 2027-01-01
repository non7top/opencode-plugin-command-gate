# Agent notes

- `make test`, `make e2e`, `make lint`, `make package` run in containers; nothing needs node on the host.
- The plugin may only turn `allow` into `ask`. Never let it loosen a permission, and ask whenever it cannot decide.
- `make eval` needs LM Studio. A prompt change needs a fresh run of it, and the results committed.
