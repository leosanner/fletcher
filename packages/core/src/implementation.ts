// What happens to a run's tickets while they are built: they start when their
// blockers are done, ask for permissions, and are judged.
import {
  isUnderWay,
  openBlockers,
  type PermissionRequest,
  type Run,
  type Ticket,
  type TicketWork,
} from "./run";
import { withStep } from "./steps";

/** The run with one of its tickets changed. */
export const withTicket = (
  run: Run,
  number: number,
  change: (ticket: Ticket) => Ticket,
): Run => ({
  ...run,
  tickets: run.tickets.map((ticket) =>
    ticket.number === number ? change(ticket) : ticket,
  ),
});

/** Whether a session on it is under way, which takes one of the places. */
const takesPlace = (ticket: Ticket) =>
  isUnderWay(ticket) ||
  // Rejected, it is about to be retried.
  (ticket.status === "failed" && !ticket.problem);

/**
 * The tickets that can start now: every blocker done, lowest number first, and
 * no more than there are places free.
 */
export function readyTickets(run: Run): number[] {
  if (run.stopped) return [];
  const atOnce = run.buildSettings?.atOnce ?? Number.POSITIVE_INFINITY;
  return run.tickets
    .filter(
      (ticket) =>
        ticket.status === "blocked" && openBlockers(run, ticket).length === 0,
    )
    .map((ticket) => ticket.number)
    .sort((a, b) => a - b)
    .slice(0, Math.max(0, atOnce - run.tickets.filter(takesPlace).length));
}

export const newWork: TicketWork = {
  seconds: 0,
  attempt: 1,
  commits: 0,
  tokens: "after-turn",
};

export function startReady(run: Run): Run {
  const ready = readyTickets(run);
  return ready.reduce(
    (next, number) =>
      withTicket(next, number, (ticket) => ({
        ...ticket,
        status: "running",
        // One that waits to be retried has its next attempt ready.
        work: ticket.work ?? newWork,
      })),
    run,
  );
}

/** The orchestrator accepts a ticket's work, which frees its place. */
export function acceptTicket(
  run: Run,
  number: number,
  result: Pick<TicketWork, "commits" | "tokens">,
): Run {
  const ticket = run.tickets.find((one) => one.number === number);
  if (ticket?.status !== "running" || !ticket.work) return run;
  const work: TicketWork = { ...ticket.work, ...result, verdict: "Accepted" };
  const judged = withTicket(run, number, (one) => ({
    ...one,
    status: "done",
    work,
  }));
  const next = startReady({
    ...judged,
    orchestrator: { ...run.orchestrator, verdict: `Accepted #${number}` },
  });
  return finishImplementationIfDone(next);
}

/** The implementation is done when no ticket is left to do; the docs follow. */
export function finishImplementationIfDone(run: Run): Run {
  const left = run.tickets.some(
    (one) => one.status !== "done" && one.status !== "skipped",
  );
  if (left) return run;
  const count = run.tickets.length;
  const all = count > 1 && run.tickets.every((one) => one.status === "done");
  const judged = all
    ? {
        ...run,
        orchestrator: {
          ...run.orchestrator,
          verdict: `Accepted all ${count}`,
        },
      }
    : run;
  return withStep(
    withStep(judged, "Implementation", { status: "done" }),
    "Document",
    { status: "running" },
  );
}

/** The work on the running tickets goes on. */
export function passTime(run: Run, seconds: number): Run {
  if (!run.tickets.some((ticket) => ticket.status === "running")) return run;
  return {
    ...run,
    elapsedSeconds: run.elapsedSeconds + seconds,
    tickets: run.tickets.map((ticket) =>
      ticket.status === "running" && ticket.work
        ? {
            ...ticket,
            work: { ...ticket.work, seconds: ticket.work.seconds + seconds },
          }
        : ticket,
    ),
  };
}

export function askPermission(
  run: Run,
  number: number,
  { wants, where }: PermissionRequest,
): Run {
  const ticket = run.tickets.find((one) => one.number === number);
  if (ticket?.status !== "running") return run;
  return withTicket(run, number, (one) => ({
    ...one,
    status: "waiting",
    permission: { wants, where },
  }));
}

/** Allowed or denied, the agent carries on. */
export function answerPermission(
  run: Run,
  number: number,
  chosen: NonNullable<PermissionRequest["chosen"]>,
): Run {
  const permission = run.tickets.find(
    (one) => one.number === number,
  )?.permission;
  if (!permission || permission.chosen) return run;
  return withTicket(run, number, (one) => ({
    ...one,
    status: "running",
    permission: { ...permission, chosen },
  }));
}
