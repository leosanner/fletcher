# Fletcher schedules implementers, not the orchestrator agent

Fletcher's own code follows the ticket map and starts each implementer as a separate session; an orchestrator session only judges their reports. We chose this over dev-workflow's approach, where the orchestrator starts native subagents, so the canvas knows exactly what is running, the order cannot drift, and roles can use different providers. The cost is that Fletcher must handle scheduling, worktrees and merging itself.
