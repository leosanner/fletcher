---
feature: development-setup
status: active
created: 2026-12-22
updated: 2026-12-30
spec: "#18"
milestone: "UI design"
---

# Development setup

The base a developer or an agent works on: a pnpm workspace holding Fletcher's desktop app and a core package, with one command each to run, build and check it. The app shows the [run screens](../run-screens/README.md) on example data. It does not run workflows yet.

## How it works

```mermaid
flowchart LR
  A[Clone the repository] --> B["pnpm install"]
  B --> C["pnpm dev: work on the app"]
  C --> D["pnpm typecheck, lint, test"]
  D --> E{All pass?}
  E -- no --> C
  E -- yes --> F[Open a pull request]
  F --> G[GitHub Actions runs the same checks]
```

The developer installs once, works with the app open, runs the checks locally, and GitHub Actions runs them again on the pull request.

## Example

Requires Node, at the version in `.nvmrc` (26), and pnpm, at the version in the `packageManager` field of `package.json` (11.5.0).

| Command | What it does | What you see |
|---|---|---|
| `pnpm install` | Installs every dependency and the Electron binary | dependencies ready |
| `pnpm dev` | Opens the desktop app, reloading changes to the React page | a window on the first screen, "Open a repository to start" |
| `pnpm build` | Builds the app | output in `packages/desktop/out/` |
| `pnpm --filter @fletcher/desktop exec electron .` | Runs the built app (after `pnpm build`) | the same window |
| `pnpm typecheck` | Typechecks both packages in strict mode | no errors |
| `pnpm lint` | Checks linting and formatting with Biome | no findings |
| `pnpm test` | Runs the Vitest tests, builds, then runs the smoke tests against the built app | every test passes, without a window appearing |

## Rules and limits

- The smoke tests keep their window hidden, and on macOS the app takes neither the focus nor a Dock icon. They still launch the app, which on Linux needs a display: CI provides a virtual one.
- `pnpm lint` does not check Markdown, SVG files, `.agents/` or `.claude/`.
- The app is not packaged, signed or distributed.
- The page has no access to Node, and there is no communication between the page and the app's main process yet.

## More

- [Technical details](./technical.md)
- [Changelog](./CHANGELOG.md)
