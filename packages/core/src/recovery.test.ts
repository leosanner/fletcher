import { expect, test } from "vitest";
import { approveTicketMap, proposeTickets } from "./approvals";
import { acceptTicket, askPermission } from "./implementation";
import { startRun } from "./questions";
import {
  rejectTicket,
  skippedWith,
  skipTicket,
  startNextAttempts,
  stopRun,
  stopTicket,
  tryAgain,
  tryAgainWithModel,
} from "./recovery";
import { type Run, runActivity, type Status, waitingItems } from "./run";
import { stepStatus, withStep } from "./steps";

const sonnet = { provider: "Claude", name: "Sonnet" } as const;
const opus = { provider: "Claude", name: "Opus" } as const;

/** #1 -> (#2, #3); #4 waits for #2, and #5 for #4. Approved. */
function started(atOnce = 3): Run {
  const run = startRun({
    id: "new",
    project: "acme-store",
    idea: "Invites.",
    model: sonnet,
  });
  if (!run) throw new Error("It did not start");
  const tickets = [[], [1], [1], [2], [4]].map((blockedBy, index) => ({
    number: index + 1,
    title: `Ticket ${index + 1}`,
    whatToBuild: "It.",
    blockedBy,
  }));
  const map = proposeTickets(
    withStep(withStep(run, "Questions", { status: "done" }), "PRD", {
      status: "done",
    }),
    tickets,
    { implementer: sonnet, atOnce },
  );
  return approveTicketMap(map);
}

const statuses = (run: Run): Status[] => run.tickets.map((one) => one.status);
const result = { commits: 2, tokens: 100 };

/** #1 done, #2 and #3 running. */
const underWay = (atOnce?: number) => acceptTicket(started(atOnce), 1, result);

const failedTwice = (run: Run) =>
  rejectTicket(
    startNextAttempts(rejectTicket(run, 2, "No test.", result)),
    2,
    "Still no test.",
    result,
  );

test("a first rejection is retried without asking", () => {
  const rejected = rejectTicket(underWay(), 2, "No test.", result);
  expect(rejected.tickets[1]).toMatchObject({
    status: "failed",
    work: { attempt: 1, verdict: "Rejected", rejections: ["No test."] },
  });
  expect(rejected.orchestrator.verdict).toBe("Rejected #2");
  expect(waitingItems(rejected)).toEqual([]);

  const retried = startNextAttempts(rejected);
  expect(retried.tickets[1]).toMatchObject({
    status: "running",
    work: { attempt: 2, rejections: ["No test."] },
  });
  expect(retried.tickets[1].work).not.toHaveProperty("verdict", "Rejected");
});

test("the second rejection waits for the developer, and others go on", () => {
  const run = failedTwice(underWay());
  expect(statuses(run)).toEqual([
    "done",
    "waiting",
    "running",
    "blocked",
    "blocked",
  ]);
  expect(run.tickets[1]).toMatchObject({
    problem: { kind: "rejected" },
    work: { attempt: 2, rejections: ["No test.", "Still no test."] },
  });
  expect(run.orchestrator.verdict).toBe("Rejected #2 twice");
  expect(waitingItems(run)).toEqual([
    {
      kind: "ticket",
      number: 2,
      title: "Ticket 2",
      permission: false,
    },
  ]);
  expect(startNextAttempts(run)).toBe(run);
});

test("trying again takes the note into a new attempt", () => {
  const run = tryAgain(failedTwice(underWay()), 2, "  Test it.  ");
  expect(run.tickets[1]).toMatchObject({
    status: "running",
    work: { attempt: 3, note: "Test it.", restarts: 2 },
  });
  expect(run.tickets[1].problem).toBeUndefined();
  // Rejected again, it is not retried on its own.
  expect(rejectTicket(run, 2, "No.", result).tickets[1].status).toBe("waiting");
});

test("a retry waits for a free place", () => {
  // With one place, #3 takes it while #2 waits.
  let run = failedTwice(underWay(1));
  expect(statuses(run).slice(1, 3)).toEqual(["waiting", "running"]);
  run = tryAgain(run, 2, "");
  expect(run.tickets[1].status).toBe("blocked");
  run = acceptTicket(run, 3, result);
  expect(run.tickets[1]).toMatchObject({
    status: "running",
    work: { attempt: 3 },
  });
});

test("a stopped ticket waits, and its attempt is not used up", () => {
  const asked = askPermission(underWay(), 2, { wants: "x", where: "y" });
  const run = stopTicket(asked, 2);
  expect(run.tickets[1]).toMatchObject({
    status: "waiting",
    problem: { kind: "stopped" },
  });
  expect(run.tickets[1].permission).toBeUndefined();
  expect(tryAgain(run, 2, "").tickets[1]).toMatchObject({
    status: "running",
    work: { attempt: 1 },
  });
  expect(stopTicket(run, 4)).toBe(run);
});

test("skipping a ticket also skips all that depend on it", () => {
  const run = failedTwice(underWay());
  expect(skippedWith(run, 2)).toEqual([4, 5]);
  const skipped = skipTicket(run, 2);
  expect(statuses(skipped)).toEqual([
    "done",
    "skipped",
    "running",
    "skipped",
    "skipped",
  ]);
  expect(waitingItems(skipped)).toEqual([]);
  // What is left is all there is to implement.
  expect(stepStatus(acceptTicket(skipped, 3, result), "Implementation")).toBe(
    "done",
  );
});

test("only a ticket that waits can be skipped or tried again", () => {
  const run = underWay();
  expect(skipTicket(run, 2)).toBe(run);
  expect(tryAgain(run, 2, "")).toBe(run);
  expect(tryAgainWithModel(run, 2, opus)).toBe(run);
});

test("another model takes over after a session error", () => {
  const run = underWay(1);
  const errored: Run = {
    ...run,
    tickets: run.tickets.map((ticket) =>
      ticket.number === 2
        ? {
            ...ticket,
            status: "waiting",
            problem: {
              kind: "session-error",
              explanation: "No such model.",
              message: "model_not_found",
              before: "No work.",
            },
          }
        : ticket,
    ),
  };
  // A session error is not tried again with the same words.
  expect(tryAgain(errored, 2, "")).toBe(errored);
  // Nor with the model that failed.
  expect(tryAgainWithModel(errored, 2, sonnet)).toBe(errored);
  const retried = tryAgainWithModel(errored, 2, opus);
  expect(retried.tickets[1]).toMatchObject({
    status: "running",
    model: opus,
    work: { attempt: 1, tokens: "after-turn" },
  });
  expect(retried.buildSettings?.implementer).toEqual(opus);
  // Those not started get the model too; those that have keep theirs.
  expect(retried.tickets.map((one) => one.model.name)).toEqual([
    "Sonnet",
    "Opus",
    "Opus",
    "Opus",
    "Opus",
  ]);
});

test("stopping the run ends its tickets and leaves it readable", () => {
  const run = stopRun(failedTwice(underWay()));
  expect(run.stopped).toBe(true);
  expect(statuses(run)).toEqual([
    "done",
    "failed",
    "failed",
    "blocked",
    "blocked",
  ]);
  expect(run.tickets.map((one) => one.problem?.kind)).toEqual([
    undefined,
    "rejected",
    "stopped",
    undefined,
    undefined,
  ]);
  expect(stepStatus(run, "Implementation")).toBe("failed");
  expect(waitingItems(run)).toEqual([]);
  expect(runActivity(run)).toBe("idle");
  expect(startNextAttempts(run)).toBe(run);
  expect(tryAgain(run, 2, "")).toBe(run);
});

test("a stopped ticket has no tokens to report, and says why", () => {
  const reason = {
    notReported:
      "It was stopped before its turn ended, so no tokens were reported.",
  };
  expect(stopTicket(underWay(), 2).tickets[1].work?.tokens).toEqual(reason);
  const ended = stopRun(underWay());
  expect(ended.tickets[1].work?.tokens).toEqual(reason);
  expect(ended.tickets[2].work?.tokens).toEqual(reason);
  // What was reported stays.
  expect(stopRun(failedTwice(underWay())).tickets[1].work?.tokens).toBe(100);
});

test("stopping the run also ends a ticket that waits for a place", () => {
  // With one place, #3 takes it while #2 waits to be tried again.
  const queued = tryAgain(failedTwice(underWay(1)), 2, "");
  const run = stopRun(queued);
  expect(run.tickets[1]).toMatchObject({
    status: "failed",
    problem: { kind: "stopped" },
    work: {
      tokens: {
        notReported:
          "The run was stopped before this attempt started, so there are no tokens to report.",
      },
    },
  });
  // What never started stays as it was.
  expect(run.tickets[3].status).toBe("blocked");
});
