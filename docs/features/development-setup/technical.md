# Development setup: technical details

## Modules

| Module | Responsibility |
|---|---|
| `packages/core` (`@fletcher/core`) | Logic with no Electron or React dependency: the run and its transitions, the ticket map layout, session reading and the example data. Uses Zod. Consumed as TypeScript source, with no build step of its own. |
| `packages/desktop` main (`src/main`) | Creates the window (content size 1440 by 900), loads the page and refuses to open other windows. |
| `packages/desktop` preload (`src/preload`) | Wired into the window but empty: no IPC yet. It is the intended only route from the page to the main process. |
| `packages/desktop` renderer (`src/renderer`) | The React [run screens](../run-screens/technical.md), styled with Tailwind CSS. |
| `packages/desktop/smoke` | Playwright smoke tests of the built app. |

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
  Renderer->>Core: import logic and example data
  Core-->>Renderer: runs, transitions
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

Smoke tests use their own suffix so Vitest does not pick them up. Each one launches the built app afresh, with `ELECTRON_RENDERER_URL` removed, and checks what the developer sees; one also reloads the window and checks that the preload script raised no error. `test:smoke` does not build: run it alone only after `pnpm build`.

### Hidden window

The tests launch the app with `FLETCHER_HIDDEN_WINDOW=1`, except when `CI` is set. On Linux a hidden window makes some tests more than ten times slower, enough to time out, and CI has only a virtual screen, so there the window is shown and the test that checks it stays hidden is skipped:

| | Normal launch | Hidden |
|---|---|---|
| Window | shown | never shown |
| macOS activation policy | default | `prohibited`: no focus, no Dock icon |
| Background throttling | on | off, so timers and animation frames keep their pace |

## CI

[`.github/workflows/ci.yml`](../../../.github/workflows/ci.yml) runs one job on `ubuntu-latest` for every pull request:

```mermaid
flowchart LR
  A["pnpm install --frozen-lockfile"] --> B["pnpm typecheck"]
  B --> C["pnpm lint"]
  C --> D["xvfb-run pnpm test, 1920x1080 screen"]
```

The virtual screen is larger than the window, so that it opens at its full size. A failing step stops the job. Node comes from `.nvmrc` and pnpm from `packageManager`.

## Known limitations

- On Linux outside CI, the hidden window makes some smoke tests time out. Set `CI=1` to show it.
