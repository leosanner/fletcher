# Run screens: technical details

## Modules

| Module | Responsibility |
|---|---|
| core `run` | The **Run** model: steps, tickets, models, permission requests, problems, and what waits for the developer |
| core `questions`, `approvals`, `implementation`, `recovery`, `finish` | Pure transitions: state and action in, new state out |
| core `layout` | Ticket map to card positions and link routes |
| core `session` | A recording, in its provider's format, to a list of entries |
| core `examples`, `exampleSpecs`, `exampleDocs` | The invented accounts, models, runs and agent |
| desktop `store` | Zustand store, the one place the screens read data from |
| desktop `steps` | What the app knows about each step: whether it opens expanded, what it asks, what approving does |
| desktop `recordings` | Bundles the recordings at build time |
| desktop `components/canvas`, `components/details` | Canvas nodes and links; the details panel |

The canvas is React Flow with custom nodes and links; positions come from core. Tabs, dropdowns, the counter's menu and the skip confirmation are Radix primitives. Docs are rendered with `react-markdown`, where links are not followed and images are not loaded. Colors and type are Tailwind theme values named by purpose in `index.css`; IBM Plex is bundled, so no network is needed.

Everything runs in the renderer: there is no IPC.

## An action

```mermaid
sequenceDiagram
  participant Screen
  participant Store
  participant Core
  participant Invented as Invented agent
  Screen->>Store: approve ticket map
  Store->>Core: approveTicketMap(run)
  Core-->>Store: run with tickets started
  Store->>Invented: exampleReply(run)
  Invented-->>Store: run with sessions assigned
  Store-->>Screen: new state
  loop every second, for runs that move
    Store->>Invented: exampleMoment(run)
    Invented->>Core: transitions
    Core-->>Store: next run
  end
```

`exampleReply` and `exampleMoment` are what real providers and the workflow engine take the place of.

## Data model

```mermaid
erDiagram
  RUN ||--|{ STEP : has
  RUN ||--o{ TICKET : has
  TICKET }o--o{ TICKET : "blocked by"
  TICKET ||--o| TICKET_WORK : "once started"
  TICKET ||--o| PERMISSION_REQUEST : latest
  TICKET ||--o| PROBLEM : "waits with"
  RUN ||--o| PRD : has
  RUN ||--o| DOCS : has
  RUN ||--o| PULL_REQUEST : has
```

Statuses of steps and tickets are `done`, `running`, `waiting`, `failed`, `blocked` and `skipped`. `waiting` is what the counter counts.

## Session entries

```ts
type SessionEntry = { id: string } & (
  | { kind: "message"; text: string }
  | { kind: "command"; command: string; state: ActionState; output?: string }
  | { kind: "edit"; path: string; change?: "add" | "update" | "delete"; state: ActionState; output?: string }
  | { kind: "subagent"; task?: string }
  | { kind: "error"; message: string }
);
```

- Claude's text arrives in pieces and again as a whole block, which replaces the pieces.
- Codex wraps a command or file change in a tool call, which is passed over.
- An interrupt in a recording, or a stop by the developer, marks running actions as stopped.
- Replay uses the recorded arrival times. The files under `docs/research/agent-sessions/recordings/` are read as they are, so changing them changes the app and its tests.

## Ticket map layout

Each ticket is one row below its lowest blocker. Links are drawn in right angles and run along each other only when they share a blocker or a blocked ticket. A link that would close a circle of blockers is left out.

## Tests

Core transitions, layout and session reading are tested with Vitest; the screens with Playwright against the built app, in a hidden window (see [development setup](../development-setup/technical.md)). Time is driven by the test clock where it matters. There are no per-component tests and no comparison with Figma.

## Design reference

The screens were built from [Fletcher UI in Figma](https://www.figma.com/design/FebGdhEybih343fvalh1xI), page "Screens". Where they differ, the code wins. The skip confirmation, skipped tickets, the "Ask for changes" field, the collapsed sidebar, the counter's list and the example data mark were not drawn there.
