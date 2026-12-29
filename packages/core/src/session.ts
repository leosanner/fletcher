// Turns a recording, in its provider's own format, into what the Session tab
// shows. It is deliberately small: the common event format comes later.
import type { Model } from "./run";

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

/** Only what is read of the providers' events, and of what the spike noted. */
type Line = {
  /** Milliseconds after the first line arrived. */
  at: number;
  event?: ClaudeEvent & CodexEvent;
  host?: { type: string; message?: string };
};

export type Recording = { provider: Model["provider"]; lines: Line[] };

/** Reads a recording: one line of JSON for each thing that arrived. */
export function readRecording(
  provider: Model["provider"],
  jsonl: string,
): Recording {
  const lines = jsonl
    .split("\n")
    .filter(Boolean)
    .map((text) => JSON.parse(text) as Line & { receivedAt: string });
  const start = Date.parse(lines[0]?.receivedAt ?? "");
  return {
    provider,
    lines: lines.map(({ receivedAt, event, host }) => ({
      at: Date.parse(receivedAt) - start,
      event,
      host,
    })),
  };
}

/** When the next line after `elapsed` arrives, if there is one. */
export function nextArrival(recording: Recording, elapsed: number) {
  return recording.lines.find((line) => line.at > elapsed)?.at;
}

/** What a session shows once `elapsed` milliseconds of it have passed. */
export function sessionAt(
  recording: Recording,
  elapsed = Number.POSITIVE_INFINITY,
): SessionEntry[] {
  const session = new Session();
  const read = recording.provider === "Claude" ? claudeReader() : codexReader();
  for (const { at, event, host } of recording.lines) {
    if (at > elapsed) break;
    if (event) read(event, session);
    else if (host?.type === "interrupt_sent") session.interrupt();
    else if (host?.type === "stream_error") session.fail(host.message ?? "");
  }
  return session.entries();
}

/** The entries so far, in the order in which each first appeared. */
class Session {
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

  entries() {
    return [...this.byId.values()];
  }
}

type ClaudeBlock = {
  type: string;
  text?: string;
  id?: string;
  name?: string;
  input?: { command?: string; file_path?: string; description?: string };
  tool_use_id?: string;
  content?: string | { type: string; text?: string }[];
  is_error?: boolean;
};

type ClaudeEvent = {
  type: string;
  subtype?: string;
  /** Set on what a subagent says and does. */
  parent_tool_use_id?: string | null;
  message?: { id?: string; content?: ClaudeBlock[] | string } & string;
  /** Of a `stream_event`: a piece of the message being written. */
  event?: {
    type: string;
    index?: number;
    message?: { id: string };
    delta?: { type: string; text?: string };
  };
  error?: string | { message: string };
  is_error?: boolean;
  result?: string;
};

function claudeReader() {
  let messageId = "";
  /** The texts written in pieces whose whole block has not arrived. */
  const pieced: string[] = [];

  return (event: ClaudeEvent, session: Session) => {
    // The subagent's own entry stands for all that happens inside it.
    if (event.parent_tool_use_id) return;
    const content = event.message?.content;
    const blocks = Array.isArray(content) ? content : [];

    if (event.type === "system" && event.subtype === "init") {
      session.newTurn();
    } else if (event.type === "stream_event" && event.event) {
      const piece = event.event;
      if (piece.message) messageId = piece.message.id;
      if (piece.delta?.type !== "text_delta") return;
      const id = `${messageId}-${piece.index}`;
      const before = session.get(id);
      if (!before) pieced.push(id);
      const text = before?.kind === "message" ? before.text : "";
      session.put({ id, kind: "message", text: text + piece.delta.text });
    } else if (event.type === "assistant") {
      for (const [index, block] of blocks.entries()) {
        if (event.error) {
          session.fail(block.text ?? String(event.error));
        } else if (block.type === "text" && block.text) {
          // It takes the place of its own pieces.
          const id = pieced.shift() ?? `${event.message?.id}-whole-${index}`;
          session.put({ id, kind: "message", text: block.text });
        } else if (block.type === "tool_use") {
          claudeCall(block, session);
        }
      }
    } else if (event.type === "user") {
      for (const block of blocks) {
        if (block.type === "tool_result") claudeResult(block, session);
      }
    } else if (event.type === "result" && event.is_error) {
      session.fail(event.result ?? event.subtype ?? "");
    }
  };
}

/** Tools that only read are left out: the list of entries is small. */
function claudeCall(block: ClaudeBlock, session: Session) {
  const id = block.id as string;
  const input = block.input ?? {};
  const state = "running";
  if (block.name === "Bash") {
    const command = input.command ?? "";
    session.put({ id, kind: "command", command, state });
  } else if (block.name === "Edit" || block.name === "Write") {
    const path = input.file_path ?? "";
    const change = block.name === "Edit" ? "update" : undefined;
    session.put({ id, kind: "edit", path, change, state });
  } else if (block.name === "Agent") {
    session.put({ id, kind: "subagent", task: input.description });
  }
}

function claudeResult(block: ClaudeBlock, session: Session) {
  const entry = session.get(block.tool_use_id as string);
  if (!entry || !("state" in entry)) return;
  const output =
    typeof block.content === "string"
      ? block.content
      : (block.content ?? []).map((part) => part.text ?? "").join("\n");
  const ended = block.is_error ? "failed" : "done";
  const state = entry.state === "stopped" ? "stopped" : ended;
  // An edit that worked has nothing to add to its path.
  if (entry.kind === "edit" && state === "done") {
    session.put({ ...entry, state });
  } else {
    session.put({ ...entry, state, output });
  }
}

type CodexEvent = {
  type: string;
  item?: {
    id: string;
    type: string;
    text?: string;
    command?: string;
    aggregated_output?: string;
    status?: string;
    changes?: { path: string; kind: "add" | "update" | "delete" }[];
    tool?: string;
  };
  message?: string;
  error?: { message: string } | string;
};

const codexStates: Record<string, ActionState> = {
  in_progress: "running",
  completed: "done",
  failed: "failed",
};

/**
 * A command and a file change come inside a `tool_call`, which is passed over
 * so that each is shown once.
 */
function codexReader() {
  let turn = 0;

  return (event: CodexEvent, session: Session) => {
    if (event.type === "turn.started") {
      // Item ids start again in each turn.
      turn++;
      session.newTurn();
    } else if (event.type === "error" || event.type === "turn.failed") {
      const error = typeof event.error === "object" ? event.error : event;
      session.fail(error.message ?? "");
    }
    const item = event.item;
    if (!item) return;
    const id = `${turn}-${item.id}`;
    const state = codexStates[item.status ?? ""] ?? "running";

    if (item.type === "agent_message") {
      session.put({ id, kind: "message", text: item.text ?? "" });
    } else if (item.type === "command_execution") {
      const output = item.aggregated_output;
      session.put({
        id,
        kind: "command",
        command: item.command ?? "",
        state,
        ...(output ? { output } : {}),
      });
    } else if (item.type === "file_change") {
      for (const [index, { path, kind }] of (item.changes ?? []).entries()) {
        const change = { id: `${id}-${index}`, path, change: kind };
        session.put({ ...change, kind: "edit", state });
      }
    } else if (item.type === "collab_tool_call") {
      // Waiting for a subagent is not another one.
      if (item.tool === "spawn_agent") session.put({ id, kind: "subagent" });
    }
  };
}
