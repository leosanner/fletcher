// What happens to a ticket that does not come through: it is rejected, stopped
// or skipped, or the whole run is stopped.
import {
  finishImplementationIfDone,
  newWork,
  startReady,
  withTicket,
} from "./implementation";
import {
  isAsking,
  isUnderWay,
  type Model,
  maxAttempts,
  type Run,
  type Ticket,
  type TicketWork,
  ticketOf,
} from "./run";
import { withStep } from "./steps";

/** "twice", or "3 times". */
export const timesWord = (times: number) =>
  times === 2 ? "twice" : `${times} times`;

/**
 * The orchestrator rejects a ticket's work. The first time, it is retried
 * without asking; after that, the developer decides.
 */
export function rejectTicket(
  run: Run,
  number: number,
  reason: string,
  result: Pick<TicketWork, "commits" | "tokens">,
): Run {
  const ticket = ticketOf(run, number);
  if (ticket?.status !== "running" || !ticket.work) return run;
  const rejections = [...(ticket.work.rejections ?? []), reason];
  const work: TicketWork = {
    ...ticket.work,
    ...result,
    verdict: "Rejected",
    rejections,
  };
  const waits = rejections.length >= maxAttempts;
  const judged = withTicket(run, number, (one) => ({
    ...one,
    work,
    ...(waits
      ? { status: "waiting", problem: { kind: "rejected" } }
      : { status: "failed" }),
  }));
  const times = waits ? ` ${timesWord(rejections.length)}` : "";
  const next = {
    ...judged,
    orchestrator: {
      ...run.orchestrator,
      verdict: `Rejected #${number}${times}`,
    },
  };
  return waits ? startReady(next) : next;
}

/** The work of a new session on a ticket, which keeps what was done. */
const restarted = (work: TicketWork, attempt: number): TicketWork => ({
  ...work,
  attempt,
  tokens: "after-turn",
  verdict: undefined,
  recording: undefined,
  note: undefined,
  restarts: (work.restarts ?? 0) + 1,
});

/** Starts the second attempt, without asking, of each ticket rejected once. */
export function startNextAttempts(run: Run): Run {
  const rejected = (ticket: Ticket) =>
    ticket.status === "failed" && !ticket.problem && ticket.work;
  if (run.stopped || !run.tickets.some(rejected)) return run;
  return {
    ...run,
    tickets: run.tickets.map((ticket) =>
      rejected(ticket) && ticket.work
        ? {
            ...ticket,
            status: "running",
            work: restarted(ticket.work, ticket.work.attempt + 1),
          }
        : ticket,
    ),
  };
}

/** A ticket the developer is deciding about. */
function deciding(run: Run, number: number) {
  const ticket = ticketOf(run, number);
  return !run.stopped && ticket?.status === "waiting" && ticket.problem
    ? { ticket, problem: ticket.problem }
    : undefined;
}

/** Puts a ticket back in line, to start as soon as there is a place for it. */
function requeue(run: Run, number: number, work: TicketWork): Run {
  return startReady(
    withTicket(run, number, (one) => ({
      ...one,
      status: "blocked",
      work,
      problem: undefined,
      permission: undefined,
    })),
  );
}

/** Tries a rejected or stopped ticket again, with what the developer adds. */
export function tryAgain(run: Run, number: number, note: string): Run {
  const found = deciding(run, number);
  if (!found || found.problem.kind === "session-error") return run;
  const work = found.ticket.work ?? newWork;
  // Only a judged attempt is used up.
  const attempt =
    found.problem.kind === "rejected" ? work.attempt + 1 : work.attempt;
  return requeue(run, number, {
    ...restarted(work, attempt),
    note: note.trim() || undefined,
  });
}

/**
 * Tries a ticket whose session ended with an error again, with this model for
 * it and for every ticket that has not started.
 */
export function tryAgainWithModel(run: Run, number: number, model: Model): Run {
  const found = deciding(run, number);
  if (found?.problem.kind !== "session-error") return run;
  // The one that failed would fail again.
  const { provider, name } = found.ticket.model;
  if (model.provider === provider && model.name === name) return run;
  const chosen: Run = {
    ...run,
    buildSettings: run.buildSettings && {
      ...run.buildSettings,
      implementer: model,
    },
    tickets: run.tickets.map((ticket) =>
      ticket.number === number || !ticket.work ? { ...ticket, model } : ticket,
    ),
  };
  const work = found.ticket.work ?? newWork;
  return requeue(chosen, number, restarted(work, work.attempt));
}

/** A turn that is stopped ends without saying what it used. */
const turnCutShort =
  "It was stopped before its turn ended, so no tokens were reported.";

/** One that waits for a place has no turn to say it. */
const neverStarted =
  "The run was stopped before this attempt started, so there are no tokens to report.";

/** The work on a ticket, which is not to hear of its tokens any more. */
function cutShort(
  work: TicketWork | undefined,
  notReported = turnCutShort,
): TicketWork | undefined {
  if (work?.tokens !== "after-turn") return work;
  return { ...work, tokens: { notReported } };
}

/** Ends the session on a ticket, which then waits for the developer. */
export function stopTicket(run: Run, number: number): Run {
  const ticket = ticketOf(run, number);
  if (!ticket || !isUnderWay(ticket)) return run;
  return startReady(
    withTicket(run, number, (one) => ({
      ...one,
      status: "waiting",
      problem: { kind: "stopped" },
      work: cutShort(one.work),
      // A request still waiting goes with the session.
      permission: isAsking(one) ? undefined : one.permission,
    })),
  );
}

/** The other tickets that skipping this one would skip too, by number. */
export function skippedWith(run: Run, number: number): number[] {
  const skipped = new Set([number]);
  // Blockers may come later in the list, so look until nothing more is found.
  for (let found = 0; found < skipped.size; ) {
    found = skipped.size;
    for (const ticket of run.tickets) {
      if (ticket.blockedBy.some((blocker) => skipped.has(blocker))) {
        skipped.add(ticket.number);
      }
    }
  }
  skipped.delete(number);
  return run.tickets
    .filter((one) => skipped.has(one.number) && one.status === "blocked")
    .map((one) => one.number)
    .sort((a, b) => a - b);
}

/** Leaves a ticket undone, along with all that depend on it. */
export function skipTicket(run: Run, number: number): Run {
  if (!deciding(run, number)) return run;
  const skipped = [number, ...skippedWith(run, number)];
  return finishImplementationIfDone(
    startReady({
      ...run,
      tickets: run.tickets.map((ticket) =>
        skipped.includes(ticket.number)
          ? { ...ticket, status: "skipped", problem: undefined }
          : ticket,
      ),
    }),
  );
}

/** Ends the run. What was under way or waiting is left as not done. */
export function stopRun(run: Run): Run {
  if (run.stopped) return run;
  const ended: Run = {
    ...run,
    stopped: true,
    tickets: run.tickets.map((ticket) =>
      ticket.status === "running" ||
      ticket.status === "waiting" ||
      ticket.status === "failed" ||
      // Tried again, it still waits for a place.
      (ticket.status === "blocked" && ticket.work)
        ? {
            ...ticket,
            status: "failed",
            // A rejected attempt is one the run stopped before retrying.
            problem: ticket.problem ?? { kind: "stopped" },
            work: cutShort(
              ticket.work,
              ticket.status === "blocked" ? neverStarted : turnCutShort,
            ),
            permission: isAsking(ticket) ? undefined : ticket.permission,
          }
        : ticket,
    ),
  };
  return withStep(ended, "Implementation", { status: "failed" });
}
