import { expect, test } from "vitest";
import {
  approveDocs,
  askForDocChanges,
  closedIssues,
  openPr,
  passCheck,
  writeDocs,
} from "./finish";
import { finishImplementationIfDone } from "./implementation";
import { type Run, type Status, stepNames, waitingCount } from "./run";

const opus = { provider: "Claude", name: "Opus" } as const;

/** A run of spec #12, its tickets #13 on in these statuses. */
function built(...statuses: Status[]): Run {
  return {
    id: "invites",
    project: "acme-store",
    title: "User invites",
    branch: "feat/user-invites",
    elapsedSeconds: 60,
    orchestrator: { model: opus, verdict: "Accepted #13" },
    steps: stepNames.map((name) => ({
      name,
      status:
        name === "Implementation"
          ? "running"
          : name === "Document" || name === "PR"
            ? "blocked"
            : "done",
    })),
    tickets: statuses.map((status, index) => ({
      number: 13 + index,
      title: `Ticket ${13 + index}`,
      whatToBuild: "Something",
      blockedBy: [],
      status,
      model: opus,
    })),
  };
}

const step = (run: Run, name: string) =>
  run.steps.find((one) => one.name === name);

const files = [
  { name: "README.md", change: "new", text: "# Invites" },
] as const;

const documented = () =>
  writeDocs(finishImplementationIfDone(built("done", "done")), [...files]);

test("the docs are written once no ticket is left to do", () => {
  const run = finishImplementationIfDone(built("done", "done"));
  expect(step(run, "Implementation")?.status).toBe("done");
  expect(step(run, "Document")?.status).toBe("running");
  expect(run.orchestrator.verdict).toBe("Accepted all 2");
  const running = built("done", "running");
  expect(finishImplementationIfDone(running)).toBe(running);
  // With one skipped, not all were accepted.
  expect(
    finishImplementationIfDone(built("done", "skipped")).orchestrator.verdict,
  ).toBe("Accepted #13");
});

test("the written docs wait for the developer", () => {
  const run = documented();
  expect(step(run, "Document")).toMatchObject({
    status: "waiting",
    summary: "Review docs",
  });
  expect(run.docs?.files).toEqual(files);
  expect(waitingCount(run)).toBe(1);
});

test("asking for changes sends the docs back with the note", () => {
  const run = askForDocChanges(documented(), "  Say who can invite. ");
  expect(step(run, "Document")?.status).toBe("running");
  expect(run.docs?.changesAsked).toEqual(["Say who can invite."]);
  const waiting = documented();
  expect(askForDocChanges(waiting, "  ")).toBe(waiting);
  expect(askForDocChanges(run, "Too late.")).toBe(run);
});

test("approved docs lead to the pull request", () => {
  const run = approveDocs(documented());
  expect(step(run, "Document")).toMatchObject({
    status: "done",
    summary: "1 file",
  });
  expect(step(run, "PR")?.status).toBe("running");
  expect(approveDocs(run)).toBe(run);
});

const opened = () =>
  openPr(approveDocs(documented()), {
    number: 18,
    title: "feat: add user invites",
    spec: 12,
    into: "main",
    commits: 5,
    checks: ["Lint", "Tests"],
  });

test("the pull request's checks finish one at a time, and it stays open", () => {
  let run = opened();
  expect(step(run, "PR")).toMatchObject({
    status: "running",
    summary: "0/2 checks",
  });
  run = passCheck(run, "Tests");
  expect(run.pr?.checks).toEqual([
    { name: "Lint", passed: false },
    { name: "Tests", passed: true },
  ]);
  expect(step(run, "PR")?.summary).toBe("1/2 checks");
  run = passCheck(run, "Lint");
  // Only merging it, on GitHub, ends the run.
  expect(step(run, "PR")).toMatchObject({
    status: "running",
    summary: "2/2 checks",
  });
  expect(passCheck(run, "Lint")).toBe(run);
});

test("the pull request closes the spec and the tickets that were done", () => {
  const run = finishImplementationIfDone(built("done", "done"));
  expect(closedIssues(run, 12)).toEqual([12, 13, 14]);
});

test("with a ticket skipped, the pull request leaves the spec open", () => {
  const run = finishImplementationIfDone(built("done", "skipped", "done"));
  expect(closedIssues(run, 12)).toEqual([13, 15]);
});

test("with every ticket skipped, the pull request closes nothing", () => {
  const run = finishImplementationIfDone(built("skipped", "skipped"));
  expect(closedIssues(run, 12)).toEqual([]);
});
