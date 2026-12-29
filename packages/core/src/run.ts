export type Status =
  | "done"
  | "running"
  /** Waiting for the developer. */
  | "waiting"
  /** A rejected attempt, before the automatic retry. */
  | "failed"
  | "blocked"
  | "skipped";

export type Step = {
  name: "Questions" | "PRD" | "Tickets" | "Implementation" | "Document" | "PR";
  status: Status;
};

export type Ticket = {
  number: number;
  title: string;
  status: Status;
};

export type Run = {
  id: string;
  project: string;
  title: string;
  branch: string;
  elapsedMinutes: number;
  steps: Step[];
  tickets: Ticket[];
};

const stepsAndTickets = (run: Run) => [...run.steps, ...run.tickets];

/** How many of the run's steps and tickets wait for the developer. */
export function waitingCount(run: Run): number {
  return stepsAndTickets(run).filter((item) => item.status === "waiting")
    .length;
}

/** What the run is doing as a whole. Waiting for the developer comes first. */
export function runActivity(run: Run): "waiting" | "running" | "idle" {
  if (waitingCount(run) > 0) return "waiting";
  const running = stepsAndTickets(run).some(
    (item) => item.status === "running",
  );
  return running ? "running" : "idle";
}
