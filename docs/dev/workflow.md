# Development workflow

How a feature goes from idea to merge. Skills marked _(user)_ are invoked by the operator by name; the others are reached by the model, usually through another skill.

```mermaid
flowchart LR
  A([Feature idea]) --> S1[1. Align<br/>grill-with-docs]
  S1 --> S2[2. Spec<br/>to-spec]
  S2 --> M{Execution<br/>mode?}
  M -- recorded in milestone --> S3[3. Tickets<br/>to-tickets]
  S3 --> S4[4. Reset context]
  S4 --> S5[5. Implement<br/>implement / implement-spec]
  S5 --> R[code-review]
  R --> Q{Run<br/>document-feature?}
  Q -- yes --> S6[6. Document<br/>document-feature]
  Q -- no --> S7
  S6 --> S7[7. PR, CI, merge<br/>pr]
  S7 --> Z([Spec and tickets closed])

  classDef align fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
  classDef spec fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
  classDef tickets fill:#fce7f3,stroke:#db2777,color:#831843
  classDef reset fill:#f3f4f6,stroke:#6b7280,color:#1f2937
  classDef implement fill:#fef3c7,stroke:#d97706,color:#78350f
  classDef document fill:#dcfce7,stroke:#16a34a,color:#14532d
  classDef ship fill:#ccfbf1,stroke:#0d9488,color:#134e4a
  classDef endpoint fill:#ffffff,stroke:#9ca3af,color:#111827

  class S1 align
  class S2,M spec
  class S3 tickets
  class S4 reset
  class S5,R implement
  class Q,S6 document
  class S7 ship
  class A,Z endpoint
```

Colors mark the phase: blue align, purple spec, pink tickets, grey reset, amber implement and review, green document, teal ship.

Each step leaves something behind that the next one reads:

| Step | Produces |
|---|---|
| 1. Align | terms in `GLOSSARY.md`, ADRs in `docs/adr/` |
| 2. Spec | spec issue, milestone (the PRD) with execution mode and models |
| 3. Tickets | sub-issues with blocking edges, order in the milestone |
| 5. Implement | code and tests on a branch, review report |
| 6. Document | `docs/features/<feature>/` updated, `CHANGELOG.md` entry |
| 7. PR | PR that closes the spec and tickets |

## 1. Align: `grill-with-docs` _(user)_

The operator brings the feature. The agent interviews them (`grilling`) until the scope is clear, and records decisions as it goes (`domain-modeling`): terms in `GLOSSARY.md`, hard-to-reverse choices as ADRs in `docs/adr/`.

When a question needs outside facts or a quick experiment, the agent can use `research` or `prototype`.

```mermaid
flowchart LR
  O[Operator] <-->|questions and answers| G[grilling]
  G -->|term resolved| GL[GLOSSARY.md]
  G -->|hard-to-reverse decision| ADR[docs/adr/]
  G -.->|needs facts| RS[research]
  G -.->|needs an experiment| P[prototype]
```

## 2. Spec: `to-spec` _(user)_

The agent turns the conversation into a spec and publishes it as a GitHub issue, inside a new milestone (the PRD). It then asks the operator for the **execution mode** (`implement` or `implement-spec`) and, for `implement`, the **models**: one for the orchestrator (the stronger one, e.g. Opus) and one for the implementer subagents (e.g. Sonnet). Both go in the milestone description. See [agents/issue-tracker.md](../agents/issue-tracker.md).

## 3. Tickets: `to-tickets` _(user)_

The agent breaks the spec into vertical-slice tickets with blocking edges and publishes them as sub-issues of the spec, in the same milestone. It then fills in the order in the milestone description.

What ends up on GitHub after steps 2 and 3:

```mermaid
flowchart TD
  MS[["Milestone: User invites<br/>Spec: #12 · Execution: implement<br/>Models: orchestrator=opus, implementer=sonnet<br/>Branch: feat/user-invites<br/>Order: #13 -> #14, #15"]]
  MS --- SP["Spec #12"]
  SP --> T1["Ticket #13"]
  SP --> T2["Ticket #14"]
  SP --> T3["Ticket #15"]
  T1 -. blocks .-> T2
  T1 -. blocks .-> T3
```

## 4. Reset context

Start a fresh session. No separate plan is written: the milestone description is the short execution note (spec, mode, models, branch, order), and the tickets carry the details.

## 5. Implement: `implement` or `implement-spec` _(user)_

Use the mode recorded in the milestone, passing the spec issue.

- `implement`: the session is an **orchestrator** on the orchestrator model. It keeps the overview and only creates agents: for each ticket in order, it starts one **implementer subagent** on the implementer model, waits for its report, checks that the commit exists, the ticket's `code-review` findings were resolved, and the suite passed, then moves on. Each subagent runs the whole single-agent loop for its ticket (`tdd`, `code-review` of its own commits, fixes); the orchestrator only adds a layer above it. One implementer at a time, all on the milestone's branch. After the last ticket, one review subagent runs `code-review` on the whole branch against the spec (spec coverage, consistency between tickets), and one implementer subagent fixes whatever it finds. If a ticket fails twice, or a report shows a problem with the spec, it stops and asks the operator. See [ADR-0002](https://github.com/rag-eia/dev-workflow/blob/6f3e50d4245393b1d899b8b0fe9f35917f32926a/docs/adr/0002-implement-orchestrates-sequential-subagents.md).
- `implement-spec`: one subagent per ticket in parallel worktrees, merged into an integration branch.

In both, implementers build with `tdd` (which uses `codebase-design`), and `code-review` checks the diff against the spec and the rules in `.agents/rules/`: for `implement`, per ticket inside each subagent and once more on the whole branch; for `implement-spec`, once on the integration branch.

```mermaid
flowchart LR
  subgraph seq [implement]
    direction LR
    O{{orchestrator}} --> I1["subagent #13<br/>tdd + review"] --> I2["subagent #14<br/>tdd + review"] --> I3["subagent #15<br/>tdd + review"]
  end
  subgraph par [implement-spec]
    direction TB
    W1["worktree #13"] --> IB[integration branch]
    W2["worktree #14"] --> IB
    W3["worktree #15"] --> IB
  end
  seq --> CR[code-review<br/>whole branch]
  par --> CR
```

## 6. Document: `document-feature`

As soon as the agent finishes implementing the spec's last ticket (after `code-review`, before the PR; the tickets themselves only close on merge), it **always asks** the operator whether to run `document-feature`, and runs it on confirmation. It does not skip the question or run the skill unasked.

The skill updates `docs/features/<feature>/` to describe what was built (README, technical notes, Mermaid diagrams, concrete examples) and adds a `CHANGELOG.md` entry with the date, spec, milestone, and tickets. See [ADR-0001](https://github.com/rag-eia/dev-workflow/blob/6f3e50d4245393b1d899b8b0fe9f35917f32926a/docs/adr/0001-feature-docs-in-docs-features.md) and the [document-after-implementation](../../.agents/rules/document-after-implementation.md) rule.

## 7. PR, CI, merge

The agent writes the PR body with `pr`, opens the PR with a Conventional Commits title that closes the spec and tickets, waits for CI (if any), and the operator merges.

The operational loop from implementation to merge, by who acts:

```mermaid
sequenceDiagram
  actor Operator
  participant Agent as Orchestrator
  participant Implementer as Implementer subagent
  participant GitHub
  Operator->>Agent: implement #12
  Agent->>GitHub: read milestone, spec, tickets, models
  loop each ticket, in order
    Agent->>Implementer: brief (ticket, spec, branch)
    Implementer->>Implementer: tdd, commit
    Implementer->>Implementer: code-review, fix, commit
    Implementer-->>Agent: report (commits, review, tests)
  end
  Agent->>Implementer: review whole branch against spec
  Implementer-->>Agent: findings
  Agent->>Implementer: fix findings (if any)
  Implementer-->>Agent: report (commits, tests)
  Agent->>Operator: Run document-feature?
  Operator-->>Agent: yes
  Agent->>Agent: update docs/features/, commit
  Agent->>GitHub: open PR (Closes #12, #13, #14, #15)
  GitHub-->>Agent: CI result
  Operator->>GitHub: merge
  GitHub->>GitHub: close spec and tickets
```

## Outside the main flow

- `diagnosing-bugs`: when something is broken, failing, or slow.

## Always

- Commits and PR titles follow [Conventional Commits](../../.agents/rules/conventional-commits.md).
- Decisions are documented: ADRs in `docs/adr/`, vocabulary in `GLOSSARY.md`, execution notes in the milestone, feature behaviour and history in `docs/features/`.
