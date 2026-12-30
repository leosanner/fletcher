# Fletcher — Project Context

## Project Overview

Fletcher is a local-first, open-source desktop application that runs configurable development workflows using existing AI coding agents: Claude Code and OpenAI Codex, and eventually Cursor. It is built first for its author's own use.

Fletcher's core is a workflow engine: agent sessions are how each step runs. Its first workflow is [dev-workflow](https://github.com/rag-eia/dev-workflow), turned into a configurable tool that works on any repository.

Fletcher does not build a new AI coding agent. It orchestrates existing agent runtimes using the user's own subscriptions and their native capabilities.

Terms used in this document are defined in [GLOSSARY.md](./GLOSSARY.md). Decisions are recorded in [docs/adr/](./docs/adr/).

## Core Principles

- Reuse existing agent runtimes and subscription-based authentication.
- Preserve native agent capabilities whenever possible.
- Abstract provider-specific communication protocols through a unified interface.
- Work on any repository without requiring files to be added to it.
- Make the work visible: UI/UX, canvas and visual explanations are central, not a later addition.
- Prioritize local execution, privacy, and architectural simplicity.
- Avoid unnecessary infrastructure and external dependencies.
- Support incremental integration of additional agent providers.

## Core Capabilities

### Projects

- Open any local repository.
- Keep workflows and skills in Fletcher's own library.
- Let a repository override them with files in `.fletcher/`.
- Respect the repository's existing `CLAUDE.md` or `AGENTS.md`.

### Workflows

- Configure steps and their order, skills and rules, providers and models, and approvals.
- GitHub Issues, milestones and git are fixed parts of a workflow, not configurable.
- Each step either continues the previous session or starts a fresh one.
- Carry context between sessions through docs, milestones and issues.

### First Workflow: dev-workflow

| Session | Steps or role | Default (example) |
|---|---|---|
| Planning (one session) | Questions, PRD, tickets | Claude, Opus |
| Implementation (new session) | Orchestrator | Claude, Opus |
| Subsessions | Implementers, one per ticket | Claude, Sonnet |

The Document and PR steps follow dev-workflow.

Each step or role has its own provider and model. The workflow sets the defaults, and they can be changed per role before a run.

### Implementation

- Show the ticket map (for example `1 -> (2,3) -> 4`) for approval before implementation starts.
- To change the map in the first version, edit the blocking links in GitHub and reload.
- Fletcher itself starts each implementer when its blockers are done.
- Unblocked tickets run in parallel, each in its own git worktree, and are merged into the spec's branch. The maximum in parallel is configurable; 1 means sequential.
- A separate orchestrator session judges each implementer's report.
- A failed ticket is retried once, then Fletcher asks the user. Tickets that depend on it wait; unrelated ones continue.
- Skipping a ticket also skips the tickets that depend on it, after Fletcher names them and the user confirms. Skipped tickets stay open on GitHub and are listed in the PR.

### Canvas and Observability

In order of priority:

1. **Watch** a run live: ticket map, subsessions under the orchestrator, status, errors and approvals.
2. **Explain** the work: diagrams of the spec, tickets and changes.
3. **Edit** workflows visually. Until then, workflows are edited as files.

Collect token usage and detect native subagent activity when the provider supports it.

## Technical Stack

| Component | Technology |
|---|---|
| Desktop application | Electron |
| Frontend | React, TypeScript, Vite |
| Desktop build | electron-vite |
| Styling | Tailwind CSS |
| Accessible components | Radix primitives (no shadcn/ui) |
| Canvas | React Flow |
| Animation | Motion |
| Local backend | Node.js, TypeScript |
| Database | SQLite |
| ORM | Drizzle ORM |
| State management | Zustand |
| Schema validation | Zod |
| Testing | Vitest, Playwright |
| Linting and formatting | Biome |
| Package management | pnpm workspaces |
| Agent integrations | Codex SDK, Claude Agent SDK |
| Desktop communication | Electron IPC |

## Architectural Direction

Fletcher should implement a provider-agnostic architecture in which each external agent is integrated through a dedicated provider adapter.

Each provider is responsible for communicating with its corresponding agent runtime, translating native events into a common format, and exposing supported capabilities to the application.

The shared orchestration layer should not depend directly on provider-specific SDKs or communication protocols.

GitHub holds the work (spec, milestone, tickets, PR). SQLite holds only what happened in Fletcher (runs, step status, approvals, events, token usage).

Initial integrations should use the official Codex SDK and Claude Agent SDK. Lower-level interfaces, such as the Codex App Server, may be introduced if concrete limitations are identified during development.

## Initial Development Strategy

Milestones, in order:

1. **Setup:** project dependencies and workspace.
2. **Integration spike:** throwaway code that runs one Claude and one Codex session and records their events, using the user's subscriptions.
3. **UI design:** designed around the recorded events, using Figma MCP and GPT Astra 6.3 as build tools (they are not Fletcher features).
4. **SDK integration:** provider adapters for sessions, streaming, status and token usage.
5. **Persistence:** SQLite and Drizzle ORM.
6. **Workflows:** the engine and the dev-workflow.
7. **Watch:** the live canvas.
8. **Edit:** visual workflow editing.

## Non-Goals

Fletcher is not intended to:

- Implement a proprietary AI coding agent.
- Reimplement native agent loops or context management.
- Replace existing model inference infrastructure.
- Require separate LLM API subscriptions for its core functionality.
- Introduce cloud infrastructure as a requirement for local execution.

The primary goal is to improve how users organize, coordinate, and interact with the AI coding agents they already use.

## Open Questions

- The structure of the `.fletcher/` folder and the workflow definition format.
- Choosing a model for a single ticket (later).
- Who merges parallel worktrees and resolves conflicts.
- Whether subscription login is allowed once others use Fletcher. Check before publishing it.
