# Agent sessions spike

Throwaway code for [#8](https://github.com/leosanner/fletcher/issues/8): runs the same scenarios through each provider's SDK and records the events. It is removed before the branch merges.

```
pnpm spike claude fix-bug
pnpm spike codex fix-bug
pnpm spike claude continue
pnpm spike:electron claude minimal
pnpm spike:electron codex minimal
```

## Scenarios

`src/scenarios.ts` says what each one asks and what is done to the session, for both providers.

| Scenario | What happens |
| --- | --- |
| `fix-bug` | Finds the bug in the sample, fixes it and runs the tests |
| `minimal` | Runs one command |
| `continue` | Gives a code word, then asks for it in a second turn that continues the session |
| `permission` | Asks for a file outside the copy, and the request is denied |
| `interrupt` | Stops a command that is running, then continues the session |
| `error` | Asks for a model that does not exist |
| `subagent` | Has a subagent read the sample |

The Codex runner cannot run `continue`, `interrupt` or `error` yet, and says so. The other scenarios have not been run with Codex (#13).

A recording holds one scenario, both turns of it where there are two. Each line has `receivedAt` and either `event`, in the provider's own format, or `host`: what the spike did or saw, such as a permission request, which Claude raises through a callback and not in its events, or an interrupt. The command exits with 0 when the scenario went as it expects: `continue` has to repeat the code word, `permission` and `interrupt` must not leave their file, and `error` has to fail because of the model. A session is also stopped after three minutes. `host` lines hold local paths too, so they are redacted like events, and are not events to count.

`minimal` is one short command, for comparing Node with Electron. `spike:electron` builds `src/electron-main.ts` with electron-vite and runs the same session from that main process, with no window. It is a separate Electron app, so `packages/desktop` is unchanged; it uses the Electron binary that installing `packages/desktop` downloads.

`pnpm-workspace.yaml` exempts the Claude Agent SDK packages from pnpm's minimum release age, because the version the spec names was newer than that. Remove the exemption with the spike.

Each session works in a new copy of `sample-repo/` in the system's temporary directory, and replaces that scenario's recording in `raw/`. Electron's recordings are named `<scenario>.electron`, so they do not replace Node's. **`raw/` is unredacted and never committed.**

## Node and Electron

On macOS, started from a terminal, both providers logged in and ran from Electron as they did from Node, with the same kinds of events. What differs:

- Electron brings its own Node (24, against the repository's 26).
- `process.execPath` is Electron's binary. The spike uses it to check that the sample's test fails, and to ask the bundled Codex CLI for its version and login, so it sets `ELECTRON_RUN_AS_NODE`. This unpackaged build ran the CLI script without it, but a packaged app's binary would start the app instead.
- The bundle runs from `out/main/`, so the spike finds its folder by looking upwards rather than relative to the source file.
- The SDKs stay outside the bundle (electron-vite's default for dependencies), and found their own executables in `node_modules`. Bundling them in, and packaging, were not tried.

An app opened from Finder gets a short `PATH` and no shell variables. Imitated by clearing the environment, both providers still logged in, but Claude's command did not find a Homebrew `node` while Codex's, run in a login shell, did. The app will have to give sessions a `PATH`.

## What a Claude session cannot leave out

The session loads no user, project or local settings, no skills of the developer's, no MCP servers and no auto memory. The SDK still brings in:

- managed policy settings, if the machine or organisation has any
- the global `~/.claude.json`, and `sandbox.credentials` entries in `~/.claude/settings.json`; moving the config directory would also lose the login
- the developer's shell profile (`~/.zshrc` or `~/.bashrc`), which Claude Code sources for its commands even when `ZDOTDIR` points elsewhere; a key exported there is visible to commands, though not used for the login
- environment variables other than those named like a key, token, secret or password, and provider settings
- Claude Code's bundled skills, plugins and subagent types
- a smaller model that Claude Code uses on its own for side tasks, beside Sonnet
- the saved session, which it keeps under `~/.claude/projects/` so that it can be continued

## What a Codex session cannot leave out

Each session gets an empty `HOME` and `CODEX_HOME` in the temporary directory, with only the login linked in, so the developer's `config.toml`, `AGENTS.md`, rules, skills, memories and shell profile are not found. Its commands cannot read the developer's home, write outside the copy or use the network. They can read other places on the machine, including the temporary directory, where earlier sessions are saved. The SDK still brings in:

- managed configuration, if the machine or organisation has any
- environment variables other than those named like a key, token, secret or password, and provider and agent settings
- the system shell profile in `/etc`
- Codex's bundled skills and subagent tools
- the saved session, which stays in that temporary `CODEX_HOME` so that it can be continued
- whatever the account itself sets on the server

The SDK runs its own bundled Codex, not the installed one; each recording's `.meta.json` names its version. No permission request reaches the developer: the SDK has no way to answer one, so anything that would ask fails.
