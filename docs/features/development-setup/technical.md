# Development setup: technical details

## Modules

| Module | Responsibility |
|---|---|
| `packages/core` (`@fletcher/core`) | Logic with no Electron dependency. Exports only `productName`. Consumed as TypeScript source, with no build step of its own. |
| `packages/desktop` main (`src/main`) | Creates the window and loads the page. |
| `packages/desktop` preload (`src/preload`) | Wired into the window but empty: no IPC yet. It is the intended only route from the page to the main process. |
| `packages/desktop` renderer (`src/renderer`) | React page styled with Tailwind CSS. |
| `packages/desktop/smoke` | Playwright smoke test of the built app. |

Both packages extend `tsconfig.base.json` (strict mode). The desktop app typechecks in two passes: `tsconfig.node.json` (main, preload, smoke test, config files) and `tsconfig.web.json` (renderer).

## Startup

```mermaid
sequenceDiagram
  participant Main
  participant Preload
  participant Renderer
  participant Core
  Main->>Main: create window
  Main->>Renderer: load page (dev server URL or built file)
  Main->>Preload: run before the page
  Renderer->>Core: import productName
  Core-->>Renderer: "Fletcher"
```

`electron-vite dev` sets `ELECTRON_RENDERER_URL`, so the main process loads the page from the dev server. Without it, the page is loaded from the build on disk. Closing all windows quits the app, except on macOS.

## Window security

| Setting | Value |
|---|---|
| `contextIsolation` | `true` |
| `nodeIntegration` | `false` |
| `sandbox` | `true` |

A sandboxed preload script has to be CommonJS, so the preload alone is built as `out/preload/index.cjs`.

## Node versions

Development and CI tooling run on the Node version in `.nvmrc` (26). The main and preload code runs on Electron's own Node, so `@types/node` follows that one (24).

## Tests

| Kind | Files | Run alone |
|---|---|---|
| Vitest | `*.test.ts` | `pnpm exec vitest run` |
| Smoke | `packages/desktop/smoke/*.smoke.ts` | `pnpm build && pnpm --filter @fletcher/desktop test:smoke` |

Smoke tests use their own suffix so Vitest does not pick them up. The smoke test removes `ELECTRON_RENDERER_URL`, launches the built app, checks for the "Fletcher" heading, then reloads the window and checks that the preload script raised no error. `test:smoke` does not build: run it alone only after `pnpm build`.

## CI

[`.github/workflows/ci.yml`](../../../.github/workflows/ci.yml) runs one job on `ubuntu-latest` for every pull request:

```mermaid
flowchart LR
  A["pnpm install --frozen-lockfile"] --> B["pnpm typecheck"]
  B --> C["pnpm lint"]
  C --> D["xvfb-run pnpm test"]
```

A failing step stops the job. Node comes from `.nvmrc` and pnpm from `packageManager`.

## Known limitations

- The CI workflow has not yet been verified on a pull request.
