export type ActionState = "running" | "done" | "failed" | "stopped";

export type SessionEntry = { id: string } & (
  | { kind: "message"; text: string }
  | { kind: "command"; command: string; state: ActionState; output?: string }
  | {
      kind: "edit";
      path: string;
      /** Absent when the provider does not say whether the file was new. */
      change?: "add" | "update" | "delete";
      state: ActionState;
      /** Why it failed. */
      output?: string;
    }
  /** `task` is absent when the provider does not send it. */
  | { kind: "subagent"; task?: string }
  | { kind: "error"; message: string }
);

/** The entries so far, in the order in which each first appeared. */
export class Entries {
  private byId = new Map<string, SessionEntry>();
  /** Whether the turn under way has said how it ended badly. */
  private over = false;

  newTurn() {
    this.over = false;
  }

  put(entry: SessionEntry) {
    this.byId.set(entry.id, entry);
  }

  get(id: string) {
    return this.byId.get(id);
  }

  /** The developer stopped the turn: that is how it ends, and is no error. */
  interrupt() {
    this.over = true;
    for (const entry of this.byId.values()) {
      if ("state" in entry && entry.state === "running") {
        this.put({ ...entry, state: "stopped" });
      }
    }
  }

  /** A provider tells of one error in several ways: the first is shown. */
  fail(message: string) {
    if (this.over) return;
    this.over = true;
    this.put({ id: `error-${this.byId.size}`, kind: "error", message });
  }

  all() {
    return [...this.byId.values()];
  }
}

/** Takes in one provider's events, one at a time. */
export type Reader = {
  read: (event: unknown, entries: Entries) => void;
  /** The developer stopped the turn under way. */
  interrupt?: () => void;
};
