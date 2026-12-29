// The approvals before implementation: of the PRD, and of the ticket map with
// the models that build it.
import {
  type BuildSettings,
  type Model,
  openBlockers,
  type Run,
  type Ticket,
} from "./run";
import { stepStatus, withStep } from "./steps";

/** Sends the PRD back with what to change. A blank note asks for nothing. */
export function askForChanges(run: Run, note: string): Run {
  const asked = note.trim();
  if (!asked || !run.prd || stepStatus(run, "PRD") !== "waiting") return run;
  const changesAsked = [...run.prd.changesAsked, asked];
  return withStep({ ...run, prd: { ...run.prd, changesAsked } }, "PRD", {
    status: "running",
  });
}

/** The PRD is agreed on, and is now split into tickets. */
export function approvePrd(run: Run): Run {
  if (stepStatus(run, "PRD") !== "waiting") return run;
  const done = withStep(run, "PRD", {
    status: "done",
    summary: run.prd && `Spec #${run.prd.spec}`,
  });
  return withStep(done, "Tickets", { status: "running" });
}

/** The tickets are cut, and their map waits for the developer. */
export function proposeTickets(
  run: Run,
  tickets: Pick<Ticket, "number" | "title" | "whatToBuild" | "blockedBy">[],
  buildSettings: BuildSettings,
): Run {
  const proposed: Run = {
    ...run,
    buildSettings,
    tickets: tickets.map((ticket) => ({
      ...ticket,
      status: "blocked",
      model: buildSettings.implementer,
    })),
  };
  return withStep(proposed, "Tickets", {
    status: "waiting",
    summary: "Approve map",
  });
}

/** What to change of who builds the tickets, and how. */
export type BuildChange = { orchestrator?: Model } & Partial<BuildSettings>;

/** Changes who orchestrates and implements, while the map waits. */
export function chooseBuildSettings(
  run: Run,
  { orchestrator, ...change }: BuildChange,
): Run {
  if (!run.buildSettings || stepStatus(run, "Tickets") !== "waiting")
    return run;
  const buildSettings = { ...run.buildSettings, ...change };
  return {
    ...run,
    buildSettings,
    orchestrator: {
      ...run.orchestrator,
      model: orchestrator ?? run.orchestrator.model,
    },
    tickets: run.tickets.map((ticket) => ({
      ...ticket,
      model: buildSettings.implementer,
    })),
  };
}

/** The tickets that start as soon as the map is approved. */
export function startsFirst(run: Run): number[] {
  return run.tickets
    .filter((ticket) => openBlockers(run, ticket).length === 0)
    .map((ticket) => ticket.number)
    .sort((a, b) => a - b)
    .slice(0, run.buildSettings?.atOnce);
}

export function approveTicketMap(run: Run): Run {
  if (stepStatus(run, "Tickets") !== "waiting") return run;
  const first = startsFirst(run);
  const started: Run = {
    ...run,
    tickets: run.tickets.map((ticket) =>
      first.includes(ticket.number)
        ? {
            ...ticket,
            status: "running",
            work: { seconds: 0, attempt: 1, commits: 0, tokens: "after-turn" },
          }
        : ticket,
    ),
  };
  return withStep(
    withStep(started, "Tickets", {
      status: "done",
      summary: `${run.tickets.length} created`,
    }),
    "Implementation",
    { status: "running" },
  );
}
