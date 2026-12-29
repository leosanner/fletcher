export type Status =
  | "done"
  | "running"
  /** Waiting for the developer. */
  | "waiting"
  /** A rejected attempt, before the automatic retry. */
  | "failed"
  | "blocked"
  | "skipped";

/** The steps of the workflow, in order. */
export const stepNames = [
  "Questions",
  "PRD",
  "Tickets",
  "Implementation",
  "Document",
  "PR",
] as const;

export type Step = {
  name: (typeof stepNames)[number];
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

/** A question the planning agent asks about the idea. */
export type Question = {
  /** Counted through all the rounds of a run. */
  number: number;
  title: string;
  context: string;
  recommendation: string;
};

/** The developer takes the recommendation, or writes their own answer. */
export type Answer = { accepted: true } | { written: string };

/** A round's questions, each with its answer once it has one. */
export type Round = (Question & { answer?: Answer })[];

/** The questions of a run, asked round by round until the idea is clear. */
export type QuestionRounds = {
  /** The model that asks. */
  model: Model;
  /** The rounds sent, the first one first. */
  answered: Round[];
  /** The round that waits to be sent, if one does. */
  open: Round | null;
};

/** What the Questions step leads to: the spec of the work, to be approved. */
export type Prd = {
  /** The number of the spec's issue. */
  spec: number;
  /** The model that wrote it. */
  model: Model;
  /** A list is numbered. */
  sections: { title: string; text: string | string[] }[];
  /** What the developer asked to change, the first note first. */
  changesAsked: string[];
};

/** How the tickets are to be built, chosen when approving their map. */
export type BuildSettings = {
  implementer: Model;
  /** The most tickets that run at the same time. */
  atOnce: number;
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
  /** Absent for a run that has no questions to show. */
  questions?: QuestionRounds;
  /** Absent for a run that has no PRD to show. */
  prd?: Prd;
  /** Absent until there is a ticket map. */
  buildSettings?: BuildSettings;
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
