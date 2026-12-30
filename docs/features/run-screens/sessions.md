# Sessions and ticket details

What one ticket's details show: its **Result**, and what was said and done in its **Session**.

The sessions are the integration spike's **Recordings**, described in [agent sessions research](../../research/agent-sessions/README.md). What they work on is **not** what the ticket describes, and the figures around them are invented.

## Result

| Fact | Example |
|---|---|
| Model | Claude · Sonnet |
| Attempt | 1 of 2 (past 2, the number alone) |
| Time | 9m 04s |
| Branch | `feat/user-invites-13` |
| Commits | 3 |
| Tokens | 48,210 |
| Subagents | only where reported, such as "1, no details" |
| Verdict | Accepted, Rejected or "Not judged yet" |

Below the facts is what to build. A ticket that has not started says "Not started" instead of zeros. While the developer is deciding about a failed or stopped ticket, only branch, commits and tokens are listed.

A value a provider did not send is never shown as zero:

| Tokens | When |
|---|---|
| After this turn | The turn is still going |
| Not reported, with the reason below the facts | The turn or session ended without usage |

## Session

```mermaid
flowchart TD
  A{Ticket's session} -- under way --> B[Entries appear at the recorded pace]
  A -- asking permission --> C[Replay waits, request shown below]
  A -- stopped --> D[Entries up to where it was stopped]
  A -- over --> E[All entries at once]
  A -- ended with an error --> F[The error view replaces the entries]
  A -- none yet --> G["No session to show yet"]
```

A replay starts when the session is first opened and goes on while it is not looked at.

| Entry | Shows |
|---|---|
| Message | The agent's text |
| Command | Running, Ran, "Ran, and it failed" or Stopped, with the command and its output |
| File edit | Added, Edited, Deleted or Wrote, with the path (no diff) |
| Subagent | What it was asked, or that this was not reported |

Tools that only read, thinking blocks and what happens inside a subagent are left out. Claude and Codex sessions share the view.

The entry type for "the session ended with an error" exists but **cannot be reached in any example**: the one ticket whose session failed shows the [error view](./recovery.md) instead.

Below the entries are the tokens, and while the session is under way, **Stop this ticket**.
