# GitHub holds the work, SQLite holds the run history

Spec, milestone, tickets and PR live in GitHub, as in dev-workflow; SQLite stores only runs, step status, approvals, events and token usage. This avoids keeping two copies of the work in sync, at the cost of requiring GitHub for every project.
