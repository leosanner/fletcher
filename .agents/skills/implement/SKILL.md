---
name: implement
description: "Implement a spec's tickets sequentially: an orchestrator agent hands each ticket, in order, to a fresh implementer subagent on the model recorded in the milestone."
disable-model-invocation: true
---

You are the **orchestrator**. You own the overview of the spec and you create the agents that do the work. You do not implement anything yourself.

The issue tracker should have been provided to you. If not, read `docs/agents/issue-tracker.md`; if it is missing, tell the user the repo is not configured for this workflow (see the dev-workflow repo).

## Roles

- **Orchestrator** (you, on the stronger model): reads the milestone, spec, and tickets; starts one implementer subagent per ticket, in order; checks each report; decides whether to continue, retry, or stop and ask the operator. You do not read source files, write code, run tests, or fix failures yourself. If you feel the urge to, start a subagent instead.
- **Implementer subagent** (one per ticket, on the implementer model): does for exactly one ticket what a single `implement` agent would do: builds it with `tdd`, reviews its own commits with `code-review`, fixes what the review raises, commits, and reports back. The orchestrator is a layer above this loop, not a replacement for any part of it.
- **Review subagent** (once, after the last ticket, on the implementer model): reviews the whole branch against the spec. It catches what per-ticket reviews can't see: spec coverage across tickets and inconsistencies between them.

## Models

Models are chosen before this step and recorded in the milestone description (`Models:` line, see `docs/agents/issue-tracker.md`):

```
Models: orchestrator=<model>, implementer=<model>
```

- The orchestrator model is the session you are running in. If it doesn't match the recorded one, tell the operator and ask whether to continue.
- Start every implementer subagent with the recorded implementer model (e.g. the `model` parameter of the Agent tool in Claude Code). If the harness can't pick a model per subagent, tell the operator before starting.
- If the milestone has no `Models:` line, ask the operator for both models, record them in the milestone, then continue.

## Steps

1. **Load the overview.** If the user passes a spec reference, fetch it. Read the milestone description (`Spec`, `Execution`, `Branch`, `Models`, `Order`) and the title and acceptance criteria of each ticket. State the spec title, the models, and the ticket order before starting. If anything is ambiguous, ask.

2. **Check the branch.** Make sure you are on the `Branch` from the milestone, creating it from the default branch if needed. All tickets land on this branch, one after another; there are no worktrees.

3. **Run the tickets in order.** Follow `Order`. A ticket starts only when all its blockers are done. For each ticket, start **one** implementer subagent, in the foreground, and wait for it to finish before starting the next. Never run two implementers at once.

   Keep the brief short and made of **context pointers**, not copied content:

   ```
   Implement ticket #<n> of spec #<spec>, on branch <branch>.
   Read the ticket and the spec from the issue tracker (docs/agents/issue-tracker.md).
   Previous tickets are already committed on this branch (see git log). Note the current HEAD before you start.
   Follow every rule in .agents/rules/.
   1. Build it with the tdd skill, at the seams the spec agreed.
      Run typechecking and the affected test files as you go.
   2. Commit to the current branch with Conventional Commits, footer `Refs #<n>`.
   3. Run the code-review skill on your commits (since the HEAD you noted), against ticket #<n> and spec #<spec>.
      Fix everything it raises and commit the fixes.
   4. Run the full test suite.
   Do not touch other tickets, open PRs, or close issues.
   Report in at most 10 lines: commit hash(es), what was built, review findings and how they were resolved, test suite result, anything left open or surprising.
   ```

   Add a pointer to an earlier report only when the next ticket really depends on it.

4. **Check each report.** Confirm the commit exists (`git log --oneline -n 5`), that `code-review` ran and its findings were resolved, and that the full test suite passed. You may read the report and git metadata; you do not review the diff yourself.
   - Report is clean: tick the ticket off and move on.
   - Report shows a failure, an incomplete ticket, or unresolved review findings: start **one** new implementer subagent to finish it, pointing it at the previous report. If it fails again, stop and ask the operator.
   - Report reveals a problem with the spec or the order (a missing ticket, a wrong blocker): stop and ask the operator. Do not rewrite tickets on your own.

5. **Review the whole branch.** When every ticket is done, start **one** review subagent:

   ```
   Run the code-review skill on branch <branch>, since its merge-base with the default branch, against spec #<spec>.
   Each ticket was already reviewed on its own. Focus on the branch as a whole:
   does it cover every user story and respect the out-of-scope section of the spec,
   and are the tickets consistent with each other (duplicated helpers, naming drift, the same problem solved two ways)?
   Do not change any code.
   Report the findings as a numbered list, or "no findings".
   ```

   If there are findings, start **one** implementer subagent to fix all of them, pointing it at the review report. It commits the fixes (footer `Refs #<spec>`), runs the full test suite, and reports back. Check that report as in step 4.

6. **Hand off.** Give the operator a short summary: tickets done, commits, per-ticket and branch review outcomes, anything left open. Then follow `.agents/rules/` (ask about `document-feature`, then the PR). Tickets close when the PR merges, not before.
