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

export const stepStatus = (run: Run, name: Step["name"]): Status | undefined =>
  run.steps.find((step) => step.name === name)?.status;
