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
  /** What the step has to show for itself, such as "9 answered". */
  summary?: string;
};

export type Model = { provider: "Claude" | "Codex"; name: string };

/** Tokens a ticket used. A provider that sends none is never counted as zero. */
export type Tokens =
  | number
  /** A provider sends them when the turn ends. */
  | "after-turn"
  /** It ended without sending them. The reason is a sentence for the developer. */
  | { notReported: string };

/** The name of a saved recording, such as "claude/fix-bug". */
export type RecordingName = `${"claude" | "codex"}/${string}`;

/** What there is to show of the work on a ticket, once it has started. */
export type TicketWork = {
  /** How long it has been worked on. */
  seconds: number;
  attempt: number;
  commits: number;
  tokens: Tokens;
  /** `notReported` says what the provider does not tell about them. */
  subagents?: { count: number; notReported?: string };
  /** The orchestrator's judgment. Absent until it judges. */
  verdict?: "Accepted" | "Rejected";
  /** Of the session on it. */
  recording?: RecordingName;
};

export type Ticket = {
  number: number;
  title: string;
  status: Status;
  /** The numbers of the tickets that block it, done or not. */
  blockedBy: number[];
  model: Model;
  whatToBuild: string;
  /** Absent until it starts. */
  work?: TicketWork;
};

export type Run = {
  id: string;
  project: string;
  title: string;
  branch: string;
  elapsedMinutes: number;
  orchestrator: {
    model: Model;
    /** Its latest judgment of a ticket, such as "Accepted #13". */
    verdict?: string;
  };
  steps: Step[];
  tickets: Ticket[];
};

/** A failed ticket is retried once. */
export const maxAttempts = 2;

/** The branch a ticket is implemented on. */
export function ticketBranch(run: Run, ticket: Ticket): string {
  return `${run.branch}-${ticket.number}`;
}

/** The numbers of the tickets a ticket still waits for. */
export function openBlockers(run: Run, ticket: Ticket): number[] {
  return ticket.blockedBy.filter((number) =>
    run.tickets.some(
      (other) => other.number === number && other.status !== "done",
    ),
  );
}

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
