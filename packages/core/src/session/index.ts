// Turns a recording, in its provider's own format, into what the Session tab
// shows. It is deliberately small: the common event format comes later.
import { z } from "zod";
import type { Model, RecordingName } from "../run";
import { claudeReader } from "./claude";
import { codexReader } from "./codex";
import { Entries, type SessionEntry } from "./entries";

export type { ActionState, SessionEntry } from "./entries";

/** A line of a recording: what arrived, or what the spike did or saw. */
const line = z.object({
  receivedAt: z.iso.datetime(),
  event: z.unknown().optional(),
  host: z
    .object({ type: z.string(), message: z.string().optional() })
    .optional(),
});

type Line = Omit<z.infer<typeof line>, "receivedAt"> & {
  /** Milliseconds after the first line arrived. */
  at: number;
};

export type Recording = { provider: Model["provider"]; lines: Line[] };

/** Reads a recording: one line of JSON for each thing that arrived. */
export function readRecording(name: RecordingName, jsonl: string): Recording {
  const lines = jsonl
    .split("\n")
    .filter(Boolean)
    .map((text) => line.parse(JSON.parse(text)));
  const start = Date.parse(lines[0]?.receivedAt ?? "");
  return {
    provider: name.startsWith("claude/") ? "Claude" : "Codex",
    lines: lines.map(({ receivedAt, ...rest }) => ({
      at: Date.parse(receivedAt) - start,
      ...rest,
    })),
  };
}

/** When the next line after `elapsed` arrives, if there is one. */
export function nextArrival(recording: Recording, elapsed: number) {
  return recording.lines.find((one) => one.at > elapsed)?.at;
}

/**
 * What a session shows once `elapsed` milliseconds of it have passed. `stopped`
 * says the developer ended it there.
 */
export function sessionAt(
  recording: Recording,
  elapsed = Number.POSITIVE_INFINITY,
  stopped = false,
): SessionEntry[] {
  const entries = new Entries();
  const reader =
    recording.provider === "Claude" ? claudeReader() : codexReader();
  for (const { at, event, host } of recording.lines) {
    if (at > elapsed) break;
    if (event) reader.read(event, entries);
    else if (host?.type === "interrupt_sent") {
      entries.interrupt();
      reader.interrupt?.();
    } else if (host?.type === "stream_error") entries.fail(host.message ?? "");
  }
  if (stopped) entries.interrupt();
  return entries.all();
}
