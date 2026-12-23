# Agent sessions spike

Throwaway code for [#8](https://github.com/leosanner/fletcher/issues/8): runs the same scenarios through each provider's SDK and records the events. It is removed before the branch merges.

```
pnpm spike claude fix-bug
pnpm spike codex fix-bug
pnpm spike claude continue
pnpm spike:electron claude minimal
pnpm spike:electron codex minimal
pnpm spike:results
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

Both providers get the same prompts and sample. With Codex, `permission` reports that no request was raised and exits with 1.

A recording holds one scenario, both turns of it where there are two. Each line has `receivedAt` and either `event`, in the provider's own format, or `host`: what the spike did or saw, such as a permission request, which Claude raises through a callback and not in its events, or an interrupt. The command exits with 0 when the scenario went as it expects: `continue` has to repeat the code word, `permission` and `interrupt` must not leave their file, and `error` has to fail because of the model. A session is also stopped after three minutes. A run that the runner stops ends with a `stopped` line saying why. For Codex, `saved_settings` lists the model and approval policy of every turn so far in the saved session, subagents included, because its events name neither. `host` lines hold local paths too, so they are redacted like events, and are not events to count.

`minimal` is one short command, for comparing Node with Electron. `spike:electron` builds `src/electron-main.ts` with electron-vite and runs the same session from that main process, with no window. It is a separate Electron app, so `packages/desktop` is unchanged; it uses the Electron binary that installing `packages/desktop` downloads.

`pnpm-workspace.yaml` exempts the Claude Agent SDK packages from pnpm's minimum release age, because the version the spec names was newer than that. Remove the exemption with the spike.

Each session works in a new copy of `sample-repo/` in the system's temporary directory, and replaces that scenario's recording in `raw/`. Electron's recordings are named `<scenario>.electron`, so they do not replace Node's. **`raw/` is unredacted and never committed.**

## Results

`pnpm spike:results` turns everything in `raw/`, side attempts included, into redacted recordings and `report.json` in `docs/research/agent-sessions/`. The committed results there were approved. Git no longer ignores that folder, so commit nothing a new run writes until it is approved. It runs no session. The list of what to check before approving is printed and saved as `raw/review.md`. Each run replaces the earlier results, except what was judged by hand: `capabilities` and `differences` are read back from `report.json`. The run stops, replacing nothing, if they are invalid or cite a line that is not there. A citation is a recording and a line number, so check them again after recording a session anew: the line can exist and no longer say the same.

Replaced are the home and repository paths, temporary directories, the username, machine name, personal names, email addresses, account and organisation identifiers, and secrets. A value keeps one placeholder everywhere, also when a provider streams it in pieces. So are process ids in socket paths, the numeric user id in temporary paths, and the local file times of `ls -l` output, which would give away the time zone. By field name, keeping the field, so are usage levels, reset times, overage status and its reason, the login's expiry time and thinking signatures; a number or boolean becomes a placeholder string. Costs and session, thread, message and request ids are kept. Names and accounts come from git's config and `~/.claude.json`; secrets are found by their format, their field or variable name, and the environment the command runs in. What a secret-like name holds is left alone where it reads as code, a type or a plain word; the review list points at it by name. None of this is proof that nothing is left: read the recordings.

In the report:

- `tokenUsage` keeps each provider's own names, which do not count the same things: Codex's input includes what was cached, Claude's does not. Claude's covers side models and subagents; Codex's leaves subagents out.
- A Codex turn's usage is the running total less the earlier one. Where an earlier turn reported none, as after an interrupt, the turn's own usage is `missing`, and the session's is the last total.
- `durationMs` runs from a turn's first event to its end, by arrival time.
- `outcome` says how the session ended, not whether the scenario went as expected: an `error` scenario that works ends `failed`.

## What differs with Codex

- **Continue:** the saved session is in the temporary `CODEX_HOME` of the first turn, so continuing needs that home again, not only the session id. The runner passes the same settings again on every resume; whether a session keeps them without that was not tried. `turn.completed` reports the session's totals so far, not the turn's.
- **Interrupt:** the SDK has no interrupt. Aborting the turn's signal kills the Codex process, and the stream throws. No event ends the turn or the `command_execution` item. The `tool_call` item around the command (`exec`) does complete, which does not mean the command did. The command did not finish, and the session could be continued.
- **Error:** an unknown model brings a warning item, then `error` and `turn.failed`, and then the stream throws. Claude names the failure in a field; Codex only in the message.
- **Subagent:** the stream has the `spawn_agent` and `wait` calls and a `sub_agent_activity` item when it completes. The subagent's messages, commands and tokens are not in it: the parent's usage leaves them out. Its saved session has them.

## Permission requests with Codex

The SDK writes the prompt and closes the CLI's input, and has no callback, so a request cannot be answered. What was tried, on the bundled Codex 0.179.0:

| Approval policy | Attempt | Result |
| --- | --- | --- |
| `never` | File tool, outside the copy | Refused. The only trace in the events is the agent's message. |
| `on-request` | File tool, outside the copy | `file_change` with status `failed`. That approval was what failed shows in the saved session and the agent's message, not in another event field. |
| `on-request` | `touch` outside the copy | The sandbox denied the command. The agent did not ask to run it outside. |
| `untrusted` | Either | Codex does not start: the policy is no longer supported, though the SDK's types still list it. |

No request event appeared in any of them, and the file was never written. The runner uses `on-request` for `permission` and `never` otherwise. The other rows were one-off edits of the runner or the prompt, not committed.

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

The SDK runs its own bundled Codex, not the installed one; each recording's `.meta.json` names its version. No permission request reaches the developer (see above).
