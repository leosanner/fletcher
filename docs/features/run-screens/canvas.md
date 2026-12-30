# Canvas

The [Canvas](../../../GLOSSARY.md) is the picture of the selected run: the six steps down the left, the **Orchestrator** with its model and latest **Verdict**, and the **Ticket map** with the links that block each ticket. Data is [example data](./README.md).

```mermaid
flowchart TD
  T13["#13 Invite model and table (done)"] --> T14["#14 Send the invite email (running)"]
  T13 --> T15["#15 Accept invite page (waiting for you)"]
  T14 --> T16["#16 Invite list in settings (blocked)"]
  T15 --> T16
  T14 --> T17["#17 Resend and revoke (blocked)"]
```

The ticket map of the "User invites" example run. Each ticket is below all its blockers; a link is dashed while its blocker is not done.

## What a ticket shows

Status, number, title, model, and either the time worked or what blocks it.

| Word | Meaning |
|---|---|
| Done | Accepted by the orchestrator |
| Running | A session is under way |
| Waiting for you | A permission request is open |
| Failed | Rejected once, about to be retried |
| Failed twice, Stopped, Session error | Waits for the developer, see [recovery](./recovery.md) |
| Blocked | A blocker is not done |
| Queued | Tried again, and waiting for a free place |
| Skipped | Left out of this run; dashed border, struck-through title |

While the map waits for approval, the orchestrator line shows the order instead, such as `#13 -> (#14, #15) -> (#16, #17)`, and the tickets that would start say "Starts first".

A step shows its status and a short summary, such as "9 answered", "Spec #12", "1 of 5 done" or "2/4 checks".

## Moving around

| Action | Mouse | Keyboard, with the canvas focused |
|---|---|---|
| Pan | Drag | Arrow keys |
| Zoom | Scroll, pinch, or the `−` and `+` buttons | `-` and `+` |
| Fit the run | **Fit** button | `0` |
| Open details | Click a step or ticket | Tab to it, then Enter |
| Close details | **Close** | Esc, which returns to the canvas |

Tickets cannot be dragged or connected. Selecting a part, or jumping to it from the waiting counter, pans until it is in view.

## Details panel

One panel beside the canvas holds the details of the selected step or ticket, with **Result** and **Session** tabs. It can be expanded, collapsed and closed. Questions, PRD and Document open expanded, where only the steps stay on the canvas and it does not pan or zoom.
