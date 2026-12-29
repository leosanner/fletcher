import { expect, test } from "vitest";
import { type Run, runActivity, type Status, waitingCount } from "./run";

function run(implementation: Status, ...tickets: Status[]): Run {
  return {
    id: "invites",
    project: "acme-store",
    title: "User invites",
    branch: "feat/user-invites",
    elapsedMinutes: 1,
    steps: [{ name: "Implementation", status: implementation }],
    tickets: tickets.map((status, index) => ({
      number: index + 1,
      title: "A ticket",
      status,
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
