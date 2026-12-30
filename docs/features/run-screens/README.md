---
feature: run-screens
status: active
created: 2026-12-30
updated: 2026-12-30
spec: "#18"
milestone: "UI design"
---

# Run screens

The screens of one **Run**, from a developer's idea to its pull request: the questions, the PRD, the ticket map, the tickets being implemented, the docs and the PR. A developer opens the app, starts a run or picks one in the sidebar, follows it on the **Canvas** and answers whatever waits for them.

**All data is example data.** No agent runs, no repository is read and nothing is sent to GitHub. An invented agent answers the developer's actions, and the sessions shown are the integration spike's recordings. Nothing is saved: closing the app loses every change. The app marks this as "Example data".

## How it works

```mermaid
flowchart LR
  A[Open repository] --> B[New run: project and idea]
  B --> C[Questions, in two rounds]
  C --> D{PRD}
  D -- ask for changes --> D
  D -- approve --> E{Ticket map}
  E -- approve and start --> F[Implementation]
  F --> G{Docs}
  G -- ask for changes --> G
  G -- approve --> H[PR: checks pass]
  H --> I[Merge on GitHub, outside the app]
```

A run goes through the six steps Questions, PRD, Tickets, Implementation, Document and PR. It waits for the developer at the questions, at three approvals (PRD, ticket map, docs) and when a ticket needs a decision.

## Example

**Open repository** opens the example projects. Four runs are already under way, so that every screen can be reached without starting one.

| Run | Project | Shows | Tickets |
|---|---|---|---|
| User invites | acme-store | A permission request | #13 done, #14 running, #15 waiting, #16 and #17 blocked |
| Export to CSV | acme-store | Codex, and values it does not report | #21 done, #22 running, #23 blocked |
| New pricing page | landing-site | A ticket that failed twice | #31 done, #32 waiting, #33 blocked, #34 running |
| Contact form | landing-site | A session that ended with an error | #41 waiting, #42 blocked |

A run started with **New run** walks the whole path. Its title and branch come from the first line of the idea ("Invite teammates by email." gives `feat/invite-teammates-by-email`), but whatever the idea is, the questions, PRD and tickets are those of an invented team-invite feature.

The example runs stand still until the developer acts on a ticket in them (allows or denies, stops, tries again, skips) or approves a step that starts work. From then on that run moves, also while another is open.

## The screens

| Part | What the developer does there |
|---|---|
| First screen | Sees example sign-in states of Claude, GitHub and Codex, and opens the repository. |
| Sidebar | Switches runs, sees which are running or waiting, starts a new run, collapses. |
| Top bar | Sees the title, branch, time and the "waiting for you" counter. |
| [Canvas](./canvas.md) | Sees steps, orchestrator and ticket map; selects a part to open its details. |
| [Approvals](./approvals.md) | Answers questions; approves the PRD, ticket map and docs; reads the PR. |
| [Sessions](./sessions.md) | Reads a ticket's result and follows its session. |
| [Recovery](./recovery.md) | Answers permission requests and deals with failed tickets and session errors. |

## What later milestones replace

Milestones are listed in [PROJECT_CONTEXT.md](../../../PROJECT_CONTEXT.md).

| Today | Replaced by |
|---|---|
| Recordings read in each provider's own format | Provider adapters and a common event format (SDK integration) |
| Invented sign-in states, models and token figures | Provider adapters (SDK integration) |
| State held in memory | SQLite (Persistence) |
| Invented agent, orchestrator, scheduling, spec, tickets, docs and PR | The workflow engine and dev-workflow, with GitHub holding the work (Workflows) |
| A canvas fed by invented time | The live canvas (Watch) |

## Rules and limits

- Every status has an icon or mark and a word; color never carries it alone.
- The keyboard reaches every action, with a visible focus.
- The window opens at 1440 by 900 and the screens stay usable at 1200 by 800.
- The app never merges a pull request, and no link leaves the app.
- "Open repository" opens the example projects, with no system dialog.
- The sign-in states are fixed: Codex shows as not signed in, yet there is an example run on Codex and Codex models can be chosen.
- The Implementation step's details say "Nothing here yet", while it runs and after it is done. So do the details of a step that has made nothing yet. No step has a session to show.

## More

- [Canvas](./canvas.md)
- [Approvals and pull request](./approvals.md)
- [Sessions and ticket details](./sessions.md)
- [Permission requests and recovery](./recovery.md)
- [Technical details](./technical.md)
- [Changelog](./CHANGELOG.md)
- Related: [ADR-0001](../../adr/0001-fletcher-schedules-implementers.md), [ADR-0003](../../adr/0003-github-holds-work-sqlite-holds-history.md), glossary terms **Run**, **Canvas**, **Step**, **Ticket**, **Approval**
