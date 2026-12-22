# AGENTS.md

`AGENTS.md` is the source of truth for agent instructions.

Fletcher is described in [PROJECT_CONTEXT.md](./PROJECT_CONTEXT.md). Read it before planning or writing code.

## Development workflow

Follow [docs/dev/workflow.md](./docs/dev/workflow.md). It was copied from [rag-eia/dev-workflow](https://github.com/rag-eia/dev-workflow) at commit `6f3e50d`. Skills live in `.agents/skills/` (`.claude/skills` is a symlink to it).

## Agent skills

### Issue tracker

GitHub Issues via `gh`, one milestone per spec. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: `GLOSSARY.md` at the root and ADRs in `docs/adr/`. See `docs/agents/domain.md`.

### Rules

Follow every file in `.agents/rules/`.
