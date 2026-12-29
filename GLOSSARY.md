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

**Question**:
Something the planning agent asks the developer about their idea, with the answer it recommends.

**Round**:
The questions asked at one time, answered and sent together.

**Ticket**:
A slice of a spec's work that can be implemented and reviewed on its own.
_Avoid_: Task, sub-issue

**Attempt**:
One try at implementing a ticket. A rejected first attempt is retried once; after the second, the developer decides.
_Avoid_: Retry

**Problem**:
Why a ticket is not worked on until the developer decides: rejected after its automatic retry, stopped, or its session ended with an error.

**Verdict**:
The orchestrator's judgment of a ticket's result: accepted or rejected.
_Avoid_: Approval, review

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

**Session**:
One continuous conversation with a provider's agent, which can be continued later. A step continues an existing session or starts a new one.
_Avoid_: Thread, conversation

**Subagent**:
An agent that a session starts itself, through its provider, to do part of its work.

**Recording**:
The saved sequence of events from one session.
_Avoid_: Log, transcript

**Run**:
One execution of a workflow on a project.
_Avoid_: Execution, job

**Canvas**:
The picture of one run, showing its steps, their tickets and the status of each. It is the center of the app, and selecting a part of it opens its details.
_Avoid_: Board, graph, diagram

**Approval**:
A point where a workflow waits for the developer before it continues.
_Avoid_: Gate, checkpoint

**Permission request**:
A point where an agent asks before taking an action, such as running a command. It belongs to a session; an approval belongs to a workflow.
_Avoid_: Approval

**Provider**:
An existing coding agent product that carries out steps, such as Claude Code or Codex.
_Avoid_: Runtime, engine
