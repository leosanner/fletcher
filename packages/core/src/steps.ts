import type { Run, Status, Step } from "./run";

/** The run with one of its steps changed. */
export const withStep = (
  run: Run,
  name: Step["name"],
  change: Partial<Step>,
): Run => ({
  ...run,
  steps: run.steps.map((step) =>
    step.name === name ? { ...step, ...change } : step,
  ),
});

/**
 * Sends what a step made back with what to change, and sets the step going
 * again. A blank note asks for nothing.
 */
export function sendBack<Key extends "prd" | "docs">(
  run: Run,
  key: Key,
  name: Step["name"],
  note: string,
): Run {
  const asked = note.trim();
  const made: Run["prd"] | Run["docs"] = run[key];
  if (!asked || !made || stepStatus(run, name) !== "waiting") return run;
  const changesAsked = [...made.changesAsked, asked];
  return withStep({ ...run, [key]: { ...made, changesAsked } }, name, {
    status: "running",
  });
}

export const stepStatus = (run: Run, name: Step["name"]): Status | undefined =>
  run.steps.find((step) => step.name === name)?.status;
