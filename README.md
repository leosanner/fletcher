Fletcher: a new way to manage AI agents. 😂

![ME and AI — Fletcher meme](assets/fletcher-meme.webp)

## Development

Requires Node, at the version in `.nvmrc`, and pnpm, at the version in the `packageManager` field of `package.json`.

| Command | What it does |
|---|---|
| `pnpm install` | Install every dependency, including the Electron binary |
| `pnpm dev` | Open the desktop app, reloading changes to the React page |
| `pnpm build` | Build the app into `packages/desktop/out/` |
| `pnpm typecheck` | Typecheck every package in strict mode |
| `pnpm lint` | Check linting and formatting with Biome |
| `pnpm test` | Run the Vitest tests, then build the app and run the smoke test |

To run the built app: `pnpm --filter @fletcher/desktop exec electron .`

### Tests

`pnpm test` runs both kinds of test:

1. Vitest tests (`*.test.ts`).
2. A Playwright smoke test (`packages/desktop/smoke/`) that launches the freshly built app and checks that its window shows the React page and that the preload script loads. A window opens briefly, so it needs a graphical session.

To run one kind only: `pnpm exec vitest run`, or `pnpm build && pnpm --filter @fletcher/desktop test:smoke`.

### CI

Every pull request is checked by GitHub Actions: see [`.github/workflows/ci.yml`](.github/workflows/ci.yml).
