# Approvals and pull request

Where a run waits for the developer before it continues, and what it ends in. Everything here is [example data](./README.md): the questions, PRD, tickets, docs and checks are invented.

```mermaid
stateDiagram-v2
  [*] --> blocked
  blocked --> running: the step before is done
  blocked --> waiting: the PRD is written
  running --> waiting: work is ready
  waiting --> running: developer asks for changes (PRD, Document)
  waiting --> done: developer approves or sends the round
```

The life of the Questions, PRD, Tickets and Document steps. In the example the agent answers at once, so "running" is not seen on these.

## Questions

A new run needs a project and a non-empty idea. The agent asks two rounds (5 and then 4 **Questions**), each with a recommendation.

- A question is accepted, or answered in the developer's own words, and can be changed until the round is sent.
- **Accept the rest and send** accepts what is unanswered and keeps what was written. A blank answer counts as unanswered.
- Earlier rounds stay visible with their answers, the latest on top.

**Own words change little.** Only the answer to question 7, how long an invite link lasts, reaches the PRD and the docs. Every other own answer is kept in the round and has no effect on what is written afterwards.

| Answer to "How long does a link last?" | The PRD says |
|---|---|
| accepted | How long a link lasts: 7 days, and an admin can send a new one. |
| "3 days." | How long a link lasts: 3 days. |

## PRD

The PRD is shown in full. **Approve** splits it into tickets. **Ask for changes** takes a note and brings the PRD back to be approved, with a "Changes you asked for" section listing every note. The rest of the text is unchanged.

## Ticket map

Nothing is implemented before the map is approved. The developer chooses, for the whole run:

| Setting | Default | Choices |
|---|---|---|
| Orchestrator | Claude · Opus | Claude · Opus, Claude · Sonnet, Codex · gpt-6.2-sol |
| Implementer | Claude · Sonnet | the same three |
| Running at once | 3 | 1 to 5 |

To change the order, the panel says to edit the blocking links on GitHub and reload. **Reload map** only answers "Reloaded: the order is the same."

## Docs

The Document step's details list the markdown files, each opened one at a time and shown formatted. A new run whose tickets are all done gets `README.md`, `technical.md` and `CHANGELOG.md`; a run with skipped tickets, or one of the other example specs, gets a `README.md` and `CHANGELOG.md` made from its done tickets. **Ask for changes** works as for the PRD: the notes are added to `README.md`.

## Pull request

After the docs are approved, the PR shows four checks (Lint, Typecheck, Tests, Smoke test), which pass one every 5 seconds, then the branch, the target (`main`), the commits and the issues merging closes.

| Tickets | Closes | Also shown |
|---|---|---|
| Spec #50, #51 to #55 all done | #50 to #55 | nothing else |
| #52 skipped, and with it #54 and #55 | #51 and #53 | the skipped tickets; the spec stays open |

**Open on GitHub**, here and elsewhere, only says that this is example data and there is nothing to open. The developer merges on GitHub, so the PR step never becomes done.
