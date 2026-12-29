// The approvals before implementation: of the PRD, and of the ticket map with
// the models that build it.
import {
  type Model,
  openBlockers,
  type Plan,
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
  return withStep(withStep(run, "PRD", { status: "done" }), "Tickets", {
    status: "running",
  });
}

/** The tickets are cut, and their map waits for the developer. */
export function proposeTickets(
  run: Run,
  tickets: Pick<Ticket, "number" | "title" | "whatToBuild" | "blockedBy">[],
  plan: Plan,
): Run {
  const proposed: Run = {
    ...run,
    plan,
    tickets: tickets.map((ticket) => ({
      ...ticket,
      status: "blocked",
      model: plan.implementer,
    })),
  };
  return withStep(proposed, "Tickets", {
    status: "waiting",
    summary: "Approve map",
  });
}

/** Changes who orchestrates and implements, while the map waits. */
export function planImplementation(
  run: Run,
  { orchestrator, ...change }: { orchestrator?: Model } & Partial<Plan>,
): Run {
  if (!run.plan || stepStatus(run, "Tickets") !== "waiting") return run;
  const plan = { ...run.plan, ...change };
  return {
    ...run,
    plan,
    orchestrator: {
      ...run.orchestrator,
      model: orchestrator ?? run.orchestrator.model,
    },
    tickets: run.tickets.map((ticket) => ({
      ...ticket,
      model: plan.implementer,
    })),
  };
}

/** The tickets that start as soon as the map is approved. */
export function startsFirst(run: Run): number[] {
  return run.tickets
    .filter((ticket) => openBlockers(run, ticket).length === 0)
    .map((ticket) => ticket.number)
    .sort((a, b) => a - b)
    .slice(0, run.plan?.atOnce);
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
