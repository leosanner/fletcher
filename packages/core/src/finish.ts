// What follows the implementation: the docs, to be approved, and the pull
// request, which is merged on GitHub.
import type { DocFile, PullRequest, Run } from "./run";
import { stepStatus, withStep } from "./steps";

/** The docs are written, or written again, and wait for the developer. */
export function writeDocs(run: Run, files: DocFile[]): Run {
  if (stepStatus(run, "Document") !== "running") return run;
  const changesAsked = run.docs?.changesAsked ?? [];
  return withStep({ ...run, docs: { files, changesAsked } }, "Document", {
    status: "waiting",
    summary: "Review docs",
  });
}

/** Sends the docs back with what to change. A blank note asks for nothing. */
export function askForDocChanges(run: Run, note: string): Run {
  const asked = note.trim();
  if (!asked || !run.docs || stepStatus(run, "Document") !== "waiting")
    return run;
  const changesAsked = [...run.docs.changesAsked, asked];
  return withStep({ ...run, docs: { ...run.docs, changesAsked } }, "Document", {
    status: "running",
  });
}

/** The docs are kept, and the pull request is opened next. */
export function approveDocs(run: Run): Run {
  if (!run.docs || stepStatus(run, "Document") !== "waiting") return run;
  const count = run.docs.files.length;
  const done = withStep(run, "Document", {
    status: "done",
    summary: `${count} ${count === 1 ? "file" : "files"}`,
  });
  return withStep(done, "PR", { status: "running" });
}

/** How far its checks have come, short enough for its step to say it. */
const checked = ({ checks }: PullRequest) =>
  `${checks.filter((check) => check.passed).length}/${checks.length} checks`;

/** The pull request is open, and its checks run. */
export function openPr(
  run: Run,
  {
    checks,
    ...opened
  }: Omit<PullRequest, "checks" | "seconds"> & { checks: string[] },
): Run {
  if (run.pr || stepStatus(run, "PR") !== "running") return run;
  const pr: PullRequest = {
    ...opened,
    seconds: 0,
    checks: checks.map((name) => ({ name, passed: false })),
  };
  return withStep({ ...run, pr }, "PR", { summary: checked(pr) });
}

/** The pull request has been open for this much longer. */
export function passOpenTime(run: Run, seconds: number): Run {
  const { pr } = run;
  if (!pr) return run;
  return {
    ...run,
    elapsedSeconds: run.elapsedSeconds + seconds,
    pr: { ...pr, seconds: pr.seconds + seconds },
  };
}

/** A check passes. The step goes on: only merging ends the run. */
export function passCheck(run: Run, name: string): Run {
  const { pr } = run;
  if (!pr?.checks.some((check) => check.name === name && !check.passed))
    return run;
  const passed: PullRequest = {
    ...pr,
    checks: pr.checks.map((check) =>
      check.name === name ? { ...check, passed: true } : check,
    ),
  };
  return withStep({ ...run, pr: passed }, "PR", { summary: checked(passed) });
}

/**
 * The issues merging closes: the tickets that were done, and the spec if none
 * was skipped.
 */
export function closedIssues(run: Run, spec: number): number[] {
  const done = run.tickets
    .filter((ticket) => ticket.status === "done")
    .map((ticket) => ticket.number);
  const all = run.tickets.every((ticket) => ticket.status !== "skipped");
  return (all ? [spec, ...done] : done).sort((a, b) => a - b);
}
