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
2. Playwright smoke tests (`packages/desktop/smoke/`) that launch the freshly built app and check what its window shows and does, and that the preload script loads. The windows stay hidden, except on CI, but still need a graphical session.

To run one kind only: `pnpm exec vitest run`, or `pnpm build && pnpm --filter @fletcher/desktop test:smoke`.

### CI

Every pull request is checked by GitHub Actions: see [`.github/workflows/ci.yml`](.github/workflows/ci.yml).
