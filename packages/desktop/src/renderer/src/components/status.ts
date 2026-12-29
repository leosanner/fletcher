import type { Status } from "@fletcher/core";

/** The word for each status. A color or an icon never goes without it. */
export const statusWords: Record<Status, string> = {
  done: "Done",
  running: "Running",
  waiting: "Waiting for you",
  failed: "Failed",
  blocked: "Blocked",
  skipped: "Skipped",
};
