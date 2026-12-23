# Agent sessions spike

Throwaway code for [#8](https://github.com/leosanner/fletcher/issues/8): runs the same scenarios through each provider's SDK and records the events. It is removed before the branch merges.

```
pnpm spike claude fix-bug
```

`pnpm-workspace.yaml` exempts the Claude Agent SDK packages from pnpm's minimum release age, because the version the spec names was newer than that. Remove the exemption with the spike.

Each session works in a new copy of `sample-repo/` in the system's temporary directory, and replaces that scenario's recording in `raw/`. **`raw/` is unredacted and never committed.**

## What a Claude session cannot leave out

The session loads no user, project or local settings, no skills of the developer's, no MCP servers and no auto memory. The SDK still brings in:

- managed policy settings, if the machine or organisation has any
- the global `~/.claude.json`, and `sandbox.credentials` entries in `~/.claude/settings.json`; moving the config directory would also lose the login
- the developer's shell profile (`~/.zshrc` or `~/.bashrc`), which Claude Code sources for its commands even when `ZDOTDIR` points elsewhere; a key exported there is visible to commands, though not used for the login
- environment variables other than API keys, tokens and provider settings
- Claude Code's bundled skills, plugins and subagent types
- a smaller model that Claude Code uses on its own for side tasks, beside Sonnet
- the session transcript, which it saves under `~/.claude/projects/` so that it can be continued
