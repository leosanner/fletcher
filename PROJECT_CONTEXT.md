# Fletcher — Project Context

## Project Overview

Fletcher is a local-first desktop application designed to manage and orchestrate existing AI coding agents, such as OpenAI Codex, Claude Code, and eventually Cursor.

The application provides a unified workspace for managing projects, interacting with agents, delegating tasks, configuring skills, and orchestrating software development workflows.

Rather than building a new AI coding agent, Fletcher acts as a management and orchestration layer on top of existing agent runtimes, leveraging the user's existing subscriptions and native agent capabilities.

## Core Principles

- Reuse existing agent runtimes and subscription-based authentication.
- Preserve native agent capabilities whenever possible.
- Abstract provider-specific communication protocols through a unified interface.
- Prioritize local execution, privacy, and architectural simplicity.
- Avoid unnecessary infrastructure and external dependencies.
- Support incremental integration of additional agent providers.

## Core Capabilities

### Project Management

- Register and organize local projects and repositories.
- Associate agent configurations, skills, and workflows with individual projects.
- Manage development sessions across multiple projects.

### Agent Management

- Initialize, resume, and terminate agent sessions.
- Send messages and receive responses through streaming interfaces where supported.
- Delegate tasks to different agent providers.
- Preserve native agent configurations, tools, skills, and context management.

### Workflow Orchestration

- Configure workflows involving multiple agents.
- Assign specialized responsibilities to individual agents.
- Support sequential and parallel task execution.
- Define task dependencies and execution conditions.
- Track workflow execution and completion.

### Observability

- Monitor agent execution status.
- Track task progress and completion.
- Collect token usage metrics when available.
- Display agent errors and execution events.
- Detect native subagent activity when supported by the provider.

## Technical Stack

| Component | Technology |
|---|---|
| Desktop application | Electron |
| Frontend | React, TypeScript, Vite |
| UI components | Tailwind CSS, shadcn/ui |
| Local backend | Node.js, TypeScript |
| Database | SQLite |
| ORM | Drizzle ORM |
| State management | Zustand |
| Schema validation | Zod |
| Testing | Vitest |
| Package management | pnpm workspaces |
| Agent integrations | Codex SDK, Claude Agent SDK |
| Desktop communication | Electron IPC |

## Architectural Direction

Fletcher should implement a provider-agnostic architecture in which each external agent is integrated through a dedicated provider adapter.

Each provider is responsible for communicating with its corresponding agent runtime, translating native events into a common format, and exposing supported capabilities to the application.

The shared orchestration layer should not depend directly on provider-specific SDKs or communication protocols.

Initial integrations should use the official Codex SDK and Claude Agent SDK. Lower-level interfaces, such as the Codex App Server, may be introduced if concrete limitations are identified during development.

## Initial Development Strategy

The first development milestone is to validate programmatic communication with existing coding agents using the user's existing subscriptions.

The initial implementation should focus on:

1. Agent authentication and initialization.
2. Session creation and resumption.
3. Message exchange and response streaming.
4. Task execution and delegation.
5. Execution status monitoring.
6. Token usage collection where supported.
7. A minimal provider abstraction.

Advanced workflow orchestration and desktop interface features should be developed after the foundational agent integrations have been validated.

## Non-Goals

Fletcher is not intended to:

- Implement a proprietary AI coding agent.
- Reimplement native agent loops or context management.
- Replace existing model inference infrastructure.
- Require separate LLM API subscriptions for its core functionality.
- Introduce cloud infrastructure as a requirement for local execution.

The primary goal is to improve how users organize, coordinate, and interact with the AI coding agents they already use.
