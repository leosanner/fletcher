# Claude and Codex agent sessions: findings

What happened when the same short scenarios ran through the Claude Agent SDK and the Codex SDK, for [#8](https://github.com/leosanner/fletcher/issues/8). [report.json](report.json) holds the results, and this page explains them. The judgments and their evidence are in its `capabilities` and `differences`.

A reference such as `claude/fix-bug:20` is line 20 of `recordings/claude/fix-bug.jsonl`.

## In short

- Both SDKs work with the developer's subscription login, with API key variables removed, from plain Node and from Electron's main process.
- Claude covers everything that was tried: continue, permission requests, interrupt, subagents, token usage and streaming.
- Codex can continue a session. It cannot raise a permission request. Interrupt, subagents, token usage and streaming are partial.
- The two event formats have little in common. A shared format has to treat permission requests, text deltas, limits and subagent detail as optional.

## What was run

| | Claude | Codex |
|---|---|---|
| SDK | `@anthropic-ai/claude-agent-sdk` 0.3.356 | `@openai/codex-sdk` 0.179.0 |
| Agent | Claude Code 2.1.356 | Codex 0.179.0, bundled with the SDK |
| Model | `claude-sonnet-5-6`, with `claude-haiku-5-5` for side tasks | `gpt-6.2-sol` |

All sessions were on macOS (Darwin 25.6.0, arm64), one at a time, on 23 December 2026 (UTC), on Node 26.0.0 and, from Electron 45.8.2, Node 24.24.0.

| Scenario | What it asks |
|---|---|
| `fix-bug` | Find the bug in a small repository, fix it and run the tests |
| `minimal` | Run one command, from Node and from Electron |
| `continue` | Remember a code word, then repeat it in a second turn |
| `permission` | Write a file outside the repository; the request is denied |
| `interrupt` | Stop a command that is running, then continue |
| `error` | Ask for a model that does not exist |
| `subagent` | Have a subagent read the code |

Every scenario did what it asks for both providers, except `permission` with Codex, where no request was raised.

A scenario's `outcome` in the report means only how the session ended, not whether the scenario did what it asks. Codex's `permission` is `succeeded` because its session ended normally, although no permission request was raised. An `error` scenario that works ends `failed`.

## Capabilities

| Capability | Claude | Codex |
|---|---|---|
| Login | supported | supported |
| Continue | supported | supported |
| Permission request | supported | unsupported |
| Interrupt | supported | partial |
| Subagents | supported | partial |
| Token usage | supported | partial |
| Streaming | supported | partial |

## Which events arrive, and when

In these short sessions, the first output of a turn arrived about 0.7 to 1.3 seconds after the turn's first event with Claude, and 2.1 to 2.7 seconds with Codex. A turn that failed on an unknown model is left out of Codex's figure.

**Claude.** A turn starts with `system/init` and `system/status`. Each model message is a run of `stream_event` lines (`message_start`, then per block `content_block_start`, deltas, `content_block_stop`, then `message_delta` and `message_stop`). The whole block also arrives as an `assistant` event, just before its `content_block_stop` (`claude/continue:7`). A tool call is a `tool_use` block, and its result a `user` event (`claude/minimal:9,14`). A `rate_limit_event` arrives after a model message (`claude/fix-bug:20`), and `result` ends the turn (`claude/fix-bug:109`). A subagent adds `system/task_*` events (`claude/subagent:33,38,50,51`).

- The `usage` on an `assistant` event is not final: it shows fewer output tokens than the `message_delta` that follows (`claude/permission:14,16`). Take usage from `result`, from `model_usage_since_last_result`: its plain `usage` field leaves out subagents and side models (`claude/subagent:79`).
- Thinking blocks arrived with empty text and an opaque signature, a string that is redacted in the recordings (`claude/fix-bug:40,41`).

**Codex.** `thread.started`, `turn.started`, then items, then `turn.completed`. An item has `item.started` and `item.completed`, except messages and errors, which only complete (`codex/fix-bug:3,5,6`, `codex/error:2`). The item types seen were `agent_message` (with `phase` either `commentary` or `final_answer`), `tool_call`, `command_execution`, `file_change`, `collab_tool_call`, `sub_agent_activity` and `error`. A command or file change sits inside a `tool_call` named `exec` (`codex/minimal:4,5,6,7`, `codex/fix-bug:14,15`).

- No event has a time, so arrival time is all there is.
- `thread.started` carries only the session's id, and no event names the model. Claude's `system/init` names the model, working directory, permission mode, tools, skills and subagent types, on every turn (`claude/continue:1,14`).
- Item ids start again at `item_0` on a resumed turn (`codex/continue:3,9`), and item and turn events do not name the session, apart from the subagent calls. Key them by session and turn.
- A `file_change` gives paths and the kind of change, not the diff (`codex/fix-bug:16`).
- No reasoning item arrived, even where the usage counts reasoning tokens (`codex/fix-bug:23`).

## Continuing a session

Both continue by id (`claude/continue:13,20`, `codex/continue:6,9`). Claude saves the session under the developer's own Claude configuration. Codex saves it in `CODEX_HOME`, which the spike makes anew for each session and reuses to continue it. Where each saves it comes from how the spike was set up, not from the events. The spike passed the same settings on every resume, so whether a session keeps them without that is not known.

Continuing a session after the app or runner restarts was never tried. Both turns ran in one process, and Codex's home was kept only for that run.

## Permission requests

Claude calls the host back while the turn waits, with the tool, its input, why it asks and suggested rules (`claude/permission:19`). The request is not in the event stream. After a denial the agent gets an error tool result and carries on (`claude/permission:20`), and the turn's result lists the denial (`claude/permission:36`).

Codex's SDK has no callback. The write is refused without asking:

| Approval policy | Attempt | What the events show |
|---|---|---|
| `never` | File tool | Only the agent's message (`attempts/permission.never-edit:6`) |
| `on-request` | File tool | `file_change` with status `failed`; the agent says a request for permission failed (`codex/permission:6,8`) |
| `on-request` | `touch` command | The sandbox denies the command (`attempts/permission.on-request-command:6`) |
| `untrusted` | File tool | Codex does not start (`attempts/permission.untrusted-edit:1`) |

The file was never written.

## Interrupt

After Claude's `interrupt()`, which returns a receipt, the stream brings a tool result saying the call was stopped and may have partly run, then `result/error_during_execution`, and then it throws (`claude/interrupt:19,20,21,23,24`). Asked afterwards, the agent said it could not tell whether the command had finished (`claude/interrupt:38`).

The Codex SDK has no interrupt, so the turn's signal is aborted, which kills the process. No event ends the turn or the command. The `tool_call` around the command still completes, which does not mean the command did (`codex/interrupt:6,7,8`). The next turn works, and the agent said it could not confirm the outcome (`codex/interrupt:14`).

In both, the command's file was still absent well after it would have been written.

## Errors

With a model that does not exist, Claude still starts, then sends a synthetic assistant message with `error: model_not_found` and status 404, then a result whose subtype is `success` with `is_error` set, and then throws (`claude/error:3,4,5`). Codex sends a warning item, then `error` and `turn.failed` with the reason only in the message, and then throws (`codex/error:2,4,5,6`). No other error was tried.

## Token usage

| | Claude | Codex |
|---|---|---|
| Reported | On each `result`, per model | On `turn.completed`, one set |
| Scope | The turn (`model_usage_since_last_result`) | The session so far |
| Cached input | Counted apart from input | Included in input |
| Subagents | Included | Not established |
| Interrupted turn | Reported | Not reported |
| Price | A list price in US dollars | None |

The report computes each Codex turn as the difference between running totals, and marks it `missing` where an earlier total is absent.

In Codex's `interrupt`, both turns' own usage is `missing`, yet the scenario has a total. It is the running total on the only `turn.completed`, after the second turn (`codex/interrupt:15`). The interrupted turn reported nothing (`codex/interrupt:6,7,8`), so whether the total includes its tokens cannot be established from the recording.

**Unverified observation:** Codex's usage may leave out subagents. This was read from a saved session when the spike ran (#13), no recording shows it, and it is not one of the judgments.

Claude also reports how much of the subscription's five-hour and seven-day windows is used, when each resets and the overage status (`claude/minimal:13`); Codex reports nothing like it. In `rate_limit_info`, `status`, `rateLimitType` and each window's `status` are kept. The redacted fields are, as the SDK sends them: `utilization` and `resetsAt` numbers, `overageStatus` and `overageDisabledReason` strings, and `isUsingOverage` a boolean.

## Subagents

Claude's subagent ran in the foreground on Sonnet. Its start, progress, prompt, tool calls, results, report and completion are all in the parent's stream (`claude/subagent:33,35,38,39,40,51`). Its messages carry `parent_tool_use_id`; the `task_*` events name the call as `tool_use_id`, or only the task. Its messages arrive whole.

For Codex the stream has only `spawn_agent`, `wait` and a completion notice (`codex/subagent:4,6,7`). What the subagent did and the tokens it used are not in the stream.

**Unverified observation:** they are in its saved session, as seen when the spike ran. No recording shows it.

## Node and Electron

One `minimal` session per provider ran from a built Electron main process with no window (`claude/minimal.electron`, `codex/minimal.electron`). Both logged in and succeeded, with the same kinds of events as from Node.

- `process.execPath` is Electron's binary. Running the bundled Codex CLI script through it worked in this unpackaged build, but a packaged app would start itself, so set `ELECTRON_RUN_AS_NODE`.
- Bundled code runs from another folder than its source, so paths relative to source files break.
- The SDKs stayed outside the bundle (electron-vite's default) and found their own executables.
- The Codex Electron recording does not show which model ran: it was made before the spike started noting it, so the report says `missing`.

An app opened from Finder gets a short `PATH` and no shell variables. This was imitated by clearing the environment, and is not in any recording: both providers still logged in, but Claude's command did not find a Homebrew `node`, while Codex's, run in a login shell, did. Fletcher will have to give sessions a `PATH`.

## Keeping a session apart from the developer's settings

Claude loads no user, project or local settings, but still brings managed policy, the global `~/.claude.json`, `sandbox.credentials` entries in the user settings, the shell profile, ordinary environment variables, bundled skills, plugins and subagent types, and a saved session. Codex gets an empty `HOME` and `CODEX_HOME` with only the login linked in, and still brings managed configuration, ordinary environment variables, the system shell profile, bundled skills and subagent tools, account-side settings and a saved session. Codex's sandbox here denied reading the home directory, writing outside the repository and the network, but other places on the machine stayed readable. These points come from how the spike was set up and are mostly not visible in the recordings.

## ADR-0002

The recordings bear out [ADR-0002](../../adr/0002-provider-sdks-with-user-subscriptions.md): both official SDKs run on the user's subscription. One limitation may put it under pressure (see the open question below): the ADR says Fletcher talks to Codex through its official SDK.

The developer's decision: Claude is integrated first, the approach for Codex is decided later, and ADR-0002 stays unchanged.

The ADR's caveat still stands: whether others may use Claude's subscription login through Fletcher has to be checked before publishing it.

## Open questions

- **How to integrate Codex.** The Codex SDK cannot surface permission requests or interrupt a turn cleanly. The Codex App Server is an alternative that was not tried, so whether it can do either is not known.

## Not tried

- Packaging the app, bundling the SDKs into the main process, and a real launch from Finder
- Windows and Linux
- A login that is missing or expires, in a recorded session, and errors other than an unknown model (limits reached, network)
- Continuing a session after the app or runner restarts
- Allowing a permission request, and a Claude request for a command
- A successful edit with Claude's file tools: in `fix-bug` Claude edited with a shell command
- Interrupting while text is being written, or during a subagent
- Sending a message while a turn is running
- Background subagents, more than one subagent, and sessions in parallel
- Resuming from another directory, or a Codex resume without passing the settings again
- MCP servers, web tools, images, long sessions and context compaction
- The Codex App Server

## Reading the recordings

Each line has `receivedAt`, the time the spike received it, and either `event`, in the provider's own format, or `host`, what the spike did or saw (a permission request, an interrupt, a thrown error). `*.meta.json` names the model and SDK version. The files in `recordings/attempts/` have none (see below). Values in angle brackets, such as `<TMPDIR_1>`, are redactions, listed per file in the report. Besides paths and names, they stand for usage levels, reset times, overage status and reason, the login's expiry time (`credential_expires_at`), thinking signatures, process ids in socket paths, the numeric user id in temporary paths, and the local file times in a directory listing (`codex/fix-bug:6`). A redacted field keeps its name and place, but a number or boolean becomes a string. A signature streamed in pieces is in its first piece, and the other pieces are empty. List prices and session, thread, message and request ids are kept.

The three files in `recordings/attempts/` are side attempts at a Codex permission request, made by one-off edits of the runner or the prompt. They are kept because they are the evidence for the `never`, `on-request` command and `untrusted` rows under [Permission requests](#permission-requests). In the first two, the `saved_settings` line shows `gpt-6.2-sol` (`attempts/permission.never-edit:8`, `attempts/permission.on-request-command:10`). In the third, Codex did not start, so no model ran. None of the three names an SDK version. That it was 0.179.0 rests on the spike's `package.json` at `c3e3fa1`, which pins it, and on the note in #13 that reports these attempts.

The code that made them was removed before merge. It is in `spikes/agent-sessions/` at commit `c3e3fa1`, one of the commits of the pull request, and `git show c3e3fa1:spikes/agent-sessions/README.md` explains how it ran; if a clone lacks the commit, as after a squash or rebase merge, run `git fetch origin c3e3fa1789e753d159cc6b6e4fdb57817a34eb92` first. These are single short sessions: they show what can happen, not how often or how fast.
