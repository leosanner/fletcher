# Fletcher

A local, open-source tool that runs configurable development workflows using the coding agents a developer already subscribes to.

## Language

**Project**:
A repository that Fletcher runs workflows on. Fletcher does not depend on any particular one.
_Avoid_: Workspace

**Workflow**:
A configurable, ordered set of steps that takes a piece of development work from idea to pull request.
_Avoid_: Pipeline, flow

**Step**:
One stage of a workflow, carried out by an agent.
_Avoid_: Phase, stage

**Ticket**:
A slice of a spec's work that can be implemented and reviewed on its own.
_Avoid_: Task, sub-issue

**Ticket map**:
The order in which a spec's tickets are implemented, showing which tickets block which.
_Avoid_: Task graph, implementation plan

**Orchestrator**:
The agent that keeps the overview of an implementation and judges each ticket's result without writing code itself.
_Avoid_: Manager, coordinator

**Implementer**:
An agent that builds exactly one ticket.
_Avoid_: Worker

**Role**:
A job within a workflow that is assigned its own provider and model, such as orchestrator or implementer.

**Run**:
One execution of a workflow on a project.
_Avoid_: Execution, job

**Approval**:
A point where a workflow waits for the developer before it continues.
_Avoid_: Gate, checkpoint

**Provider**:
An existing coding agent product that carries out steps, such as Claude Code or Codex.
_Avoid_: Runtime, engine
