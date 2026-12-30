# Permission requests and recovery

What needs the developer while tickets are implemented. The requests, rejections and errors are [example data](./README.md); the error message is the one in the recording.

## A ticket's life

```mermaid
stateDiagram-v2
  [*] --> blocked
  blocked --> running: blockers done and a place free
  running --> waiting: permission request
  waiting --> running: allow or deny
  running --> done: accepted
  running --> failed: rejected once
  failed --> running: retried without asking
  running --> waiting: rejected twice, or stopped
  waiting --> blocked: try again
  waiting --> skipped: skip
```

A skipped ticket takes the blocked tickets that depend on it with it. A session error also leaves a ticket waiting. Stopping the run ends it in "failed".

## The waiting counter

The top bar counts every step and ticket that waits. With one item, selecting the counter opens it; with several, it lists them, such as `#15 Accept invite page · Permission request`. The sidebar says which runs wait or run, also when collapsed.

## Permission requests

A request says what the agent wants and where, for example "Claude wants to write a file outside this ticket's worktree." at `~/shared/emails/invite.html`. **Allow** and **Deny** both let the ticket continue, and the session says which was chosen. Only Claude tickets ask (**Permission request** in the [glossary](../../../GLOSSARY.md)).

## Decisions

| Situation | Choices |
|---|---|
| Rejected once | none: retried without asking |
| Rejected twice | Try again with an optional note, Skip ticket, Stop run |
| Stopped with **Stop this ticket** | the same three |
| Session error | Another model and try again, or Stop run |

- A rejected ticket shows why each attempt was rejected, the latest first.
- A session error cannot be skipped or retried on the same model. It shows a plain explanation and the provider's message. The model chosen applies to that ticket, every ticket not yet started, and the run's implementer.
- **Skip ticket** first names every ticket that depends on it. Skipped tickets stay open on GitHub and are listed in the PR.
- Unrelated tickets keep running while one waits.
- A stopped attempt does not count as one of the two.
- **Stop run** is offered only on a ticket that waits for a decision or has a session error. A stopped run cannot be resumed; it stays readable.

## How the invented work moves

| In a run of the invite spec (tickets by place) | What happens |
|---|---|
| Ticket 2 and 3, on a Claude model | Ask permission after 6 and 9 seconds of work |
| Ticket 5 | Rejected on its first attempt, then retried |
| Any running ticket | Ends each time another 30 seconds of its work have passed |
