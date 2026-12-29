import { expect, test } from "vitest";
import { approveTicketMap, proposeTickets } from "./approvals";
import {
  acceptTicket,
  answerPermission,
  askPermission,
  passTime,
} from "./implementation";
import { startRun } from "./questions";
import { type Run, type Status, waitingItems } from "./run";
import { withStep } from "./steps";

const sonnet = { provider: "Claude", name: "Sonnet" } as const;

/** #1 -> (#2, #3, #4) -> #5, which waits for #2 and #3, approved. */
function started(atOnce: number): Run {
  const run = startRun({
    id: "new",
    project: "acme-store",
    idea: "Invites.",
    model: sonnet,
  });
  if (!run) throw new Error("It did not start");
  const tickets = [[], [1], [1], [1], [2, 3]].map((blockedBy, index) => ({
    number: index + 1,
    title: `Ticket ${index + 1}`,
    whatToBuild: "It.",
    blockedBy,
  }));
  const map = proposeTickets(
    withStep(run, "PRD", { status: "done" }),
    tickets,
    {
      implementer: sonnet,
      atOnce,
    },
  );
  return approveTicketMap(map);
}

const statuses = (run: Run): Status[] => run.tickets.map((one) => one.status);
const result = { commits: 2, tokens: 100 };

test("an accepted ticket is done, and the orchestrator says so", () => {
  const run = acceptTicket(started(2), 1, result);
  expect(run.tickets[0]).toMatchObject({
    status: "done",
    work: { verdict: "Accepted", commits: 2, tokens: 100 },
  });
  expect(run.orchestrator.verdict).toBe("Accepted #1");
});

test("a ticket starts once all its blockers are done, up to the maximum", () => {
  let run = started(2);
  expect(statuses(run)).toEqual([
    "running",
    "blocked",
    "blocked",
    "blocked",
    "blocked",
  ]);
  run = acceptTicket(run, 1, result);
  expect(statuses(run)).toEqual([
    "done",
    "running",
    "running",
    "blocked",
    "blocked",
  ]);
  // #4 takes the free place; #5 still waits for #3.
  run = acceptTicket(run, 2, result);
  expect(statuses(run)).toEqual([
    "done",
    "done",
    "running",
    "running",
    "blocked",
  ]);
  run = acceptTicket(run, 3, result);
  expect(statuses(run)).toEqual(["done", "done", "done", "running", "running"]);
});

test("the implementation is done when every ticket is", () => {
  let run = started(5);
  for (const number of [1, 2, 3, 4]) run = acceptTicket(run, number, result);
  const status = () =>
    run.steps.find((one) => one.name === "Implementation")?.status;
  expect(status()).toBe("running");
  run = acceptTicket(run, 5, result);
  expect(status()).toBe("done");
});

test("only a running ticket is accepted", () => {
  const run = started(2);
  expect(acceptTicket(run, 5, result)).toBe(run);
});

const request = { wants: "write a file", where: "~/shared/invite.html" };

test("time passes for the running tickets only", () => {
  const run = passTime(askPermission(passTime(started(2), 5), 1, request), 7);
  expect(run.tickets.map((one) => one.work?.seconds)).toEqual([
    5,
    undefined,
    undefined,
    undefined,
    undefined,
  ]);
});

test("a permission request makes its ticket wait, holding its place", () => {
  let run = acceptTicket(started(2), 1, result);
  run = askPermission(run, 2, request);
  expect(run.tickets[1]).toMatchObject({
    status: "waiting",
    permission: request,
  });
  // #3 is done, and only one place is free of the two.
  run = acceptTicket(run, 3, result);
  expect(statuses(run)).toEqual([
    "done",
    "waiting",
    "done",
    "running",
    "blocked",
  ]);
});

test.each(["allowed", "denied"] as const)(
  "a ticket whose request is %s goes on",
  (chosen) => {
    const asked = askPermission(started(2), 1, request);
    const run = answerPermission(asked, 1, chosen);
    expect(run.tickets[0]).toMatchObject({
      status: "running",
      permission: { ...request, chosen },
    });
    // It is answered once.
    expect(answerPermission(run, 1, "denied")).toBe(run);
  },
);

test("everything that waits for the developer is listed", () => {
  let run = acceptTicket(started(3), 1, result);
  expect(waitingItems(run)).toEqual([]);
  run = askPermission(askPermission(run, 3, request), 2, request);
  expect(waitingItems(run)).toEqual([
    { kind: "ticket", number: 2, title: "Ticket 2", permission: true },
    { kind: "ticket", number: 3, title: "Ticket 3", permission: true },
  ]);
  expect(waitingItems(withStep(run, "PRD", { status: "waiting" }))[0]).toEqual({
    kind: "step",
    name: "PRD",
  });
});
