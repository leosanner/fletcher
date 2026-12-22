Fletcher: a new way to manage AI agents. 😂

![ME and AI — Fletcher meme](assets/fletcher-meme.webp)

## Development

Requires Node 26 (see `.nvmrc`) and pnpm 11.5.0 (see `packageManager` in `package.json`).

| Command | What it does |
|---|---|
| `pnpm install` | Install every dependency, including the Electron binary |
| `pnpm dev` | Open the desktop app, reloading changes to the React page |
| `pnpm build` | Build the app into `packages/desktop/out/` |
| `pnpm typecheck` | Typecheck every package in strict mode |
| `pnpm lint` | Check linting and formatting with Biome |
| `pnpm test` | Run the Vitest tests |

To run the built app: `pnpm --filter @fletcher/desktop exec electron .`
