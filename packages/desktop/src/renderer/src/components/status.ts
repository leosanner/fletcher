import {
  maxAttempts,
  type Status,
  type Ticket,
  timesWord,
} from "@fletcher/core";

/** The word for each status. A color or an icon never goes without it. */
export const statusWords: Record<Status, string> = {
  done: "Done",
  running: "Running",
  waiting: "Waiting for you",
  failed: "Failed",
  blocked: "Blocked",
  skipped: "Skipped",
};

/** The word for a ticket's status, which says why it is not worked on. */
export function ticketWord({ status, problem, work }: Ticket) {
  // Tried again, with every place taken.
  if (status === "blocked" && work) return "Queued";
  if (!problem) return statusWords[status];
  if (problem.kind === "stopped") return "Stopped";
  if (problem.kind === "session-error") return "Session error";
  return `Failed ${timesWord(work?.rejections?.length ?? maxAttempts)}`;
}
