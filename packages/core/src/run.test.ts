import { expect, test } from "vitest";
import {
  openBlockers,
  type Run,
  runActivity,
  type Status,
  waitingCount,
} from "./run";

function run(implementation: Status, ...tickets: Status[]): Run {
  return {
    id: "invites",
    project: "acme-store",
    title: "User invites",
    branch: "feat/user-invites",
    elapsedSeconds: 60,
    orchestrator: { model: { provider: "Claude", name: "Opus" } },
    steps: [{ name: "Implementation", status: implementation }],
    tickets: tickets.map((status, index) => ({
      number: index + 1,
      title: "A ticket",
      whatToBuild: "Something",
      status,
      blockedBy: [],
      model: { provider: "Claude", name: "Sonnet" },
    })),
  };
}

test("a run waits for the developer even while other tickets run", () => {
  const waiting = run("running", "running", "waiting", "waiting");
  expect(runActivity(waiting)).toBe("waiting");
  expect(waitingCount(waiting)).toBe(2);
});

test("a run with nothing waiting is running or idle", () => {
  expect(runActivity(run("running", "done", "blocked"))).toBe("running");
  expect(runActivity(run("done", "done", "skipped"))).toBe("idle");
});

test("a ticket waits only for the blockers that are not done", () => {
  const map = run("running", "done", "running", "blocked");
  const ticket = { ...map.tickets[2], blockedBy: [1, 2] };
  expect(openBlockers(map, ticket)).toEqual([2]);
});
