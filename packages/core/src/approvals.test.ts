import { expect, test } from "vitest";
import {
  approvePrd,
  approveTicketMap,
  askForChanges,
  chooseBuildSettings,
  proposeTickets,
} from "./approvals";
import { readyTickets } from "./implementation";
import { type Model, type Run, stepNames, waitingCount } from "./run";

const opus: Model = { provider: "Claude", name: "Opus" };
const sonnet: Model = { provider: "Claude", name: "Sonnet" };
const codex: Model = { provider: "Codex", name: "gpt" };

/** A run whose PRD waits for the developer. */
function reviewing(): Run {
  return {
    id: "invites",
    project: "acme-store",
    title: "User invites",
    branch: "feat/user-invites",
    elapsedSeconds: 60,
    orchestrator: { model: opus },
    steps: stepNames.map((name) => ({
      name,
      status:
        name === "Questions" ? "done" : name === "PRD" ? "waiting" : "blocked",
    })),
    tickets: [],
    prd: { spec: 12, model: opus, sections: [], changesAsked: [] },
  };
}

const ticket = (number: number, ...blockedBy: number[]) => ({
  number,
  title: `Ticket ${number}`,
  whatToBuild: "Something",
  blockedBy,
});

const proposed = (...tickets: ReturnType<typeof ticket>[]) =>
  proposeTickets(approvePrd(reviewing()), tickets, {
    implementer: sonnet,
    atOnce: 3,
  });

const step = (run: Run, name: string) =>
  run.steps.find((one) => one.name === name);

const statuses = (run: Run) => run.tickets.map((one) => one.status);

test("asking for changes sends the PRD back with the note", () => {
  const run = askForChanges(reviewing(), "  Links last a day. ");
  expect(step(run, "PRD")?.status).toBe("running");
  expect(run.prd?.changesAsked).toEqual(["Links last a day."]);
  expect(waitingCount(run)).toBe(0);
});

test("a blank note asks for nothing", () => {
  const run = reviewing();
  expect(askForChanges(run, " \n ")).toBe(run);
});

test("an approved PRD is split into tickets", () => {
  const run = approvePrd(reviewing());
  expect(step(run, "PRD")).toEqual({
    name: "PRD",
    status: "done",
    summary: "Spec #12",
  });
  expect(step(run, "Tickets")?.status).toBe("running");
  // It cannot be approved, or sent back, twice.
  expect(approvePrd(run)).toBe(run);
  expect(askForChanges(run, "Too late.")).toBe(run);
});

test("a ticket map waits for approval with nothing started", () => {
  const run = proposed(ticket(1), ticket(2, 1));
  expect(step(run, "Tickets")).toEqual({
    name: "Tickets",
    status: "waiting",
    summary: "Approve map",
  });
  expect(step(run, "Implementation")?.status).toBe("blocked");
  expect(statuses(run)).toEqual(["blocked", "blocked"]);
  expect(run.tickets.map((one) => one.model)).toEqual([sonnet, sonnet]);
});

test("the unblocked tickets start first, as many as may run at once", () => {
  const run = proposed(ticket(3), ticket(1), ticket(2), ticket(4, 1));
  expect(readyTickets(run)).toEqual([1, 2, 3]);
  expect(readyTickets(chooseBuildSettings(run, { atOnce: 1 }))).toEqual([1]);
});

test("the models chosen go to the orchestrator and every ticket", () => {
  let run = proposed(ticket(1), ticket(2, 1));
  run = chooseBuildSettings(run, { orchestrator: sonnet });
  run = chooseBuildSettings(run, { implementer: codex });
  expect(run.orchestrator.model).toEqual(sonnet);
  expect(run.buildSettings).toEqual({ implementer: codex, atOnce: 3 });
  expect(run.tickets.map((one) => one.model)).toEqual([codex, codex]);
});

test("approving the map starts the implementation", () => {
  const run = approveTicketMap(proposed(ticket(1), ticket(2, 1)));
  expect(step(run, "Tickets")).toEqual({
    name: "Tickets",
    status: "done",
    summary: "2 created",
  });
  expect(step(run, "Implementation")?.status).toBe("running");
  expect(statuses(run)).toEqual(["running", "blocked"]);
  expect(run.tickets[0].work).toEqual({
    seconds: 0,
    attempt: 1,
    commits: 0,
    tokens: "after-turn",
  });
  // The choice is made: it stays as approved.
  expect(chooseBuildSettings(run, { implementer: codex })).toBe(run);
  expect(approveTicketMap(run)).toBe(run);
});
