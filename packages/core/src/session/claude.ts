import { z } from "zod";
import type { Entries, Reader } from "./entries";

/** Only what is read of the Claude Agent SDK's events. */
const block = z.object({
  type: z.string(),
  text: z.string().optional(),
  id: z.string().optional(),
  name: z.string().optional(),
  input: z
    .object({
      command: z.string().optional(),
      file_path: z.string().optional(),
      description: z.string().optional(),
    })
    .optional(),
  tool_use_id: z.string().optional(),
  content: z
    .union([z.string(), z.array(z.object({ text: z.string().optional() }))])
    .optional(),
  is_error: z.boolean().optional(),
});

const claudeEvent = z.object({
  type: z.string(),
  subtype: z.string().optional(),
  /** Set on what a subagent says and does. */
  parent_tool_use_id: z.string().nullish(),
  // Some events have a sentence here.
  message: z
    .union([
      z.string(),
      z.object({
        id: z.string().optional(),
        content: z.union([z.string(), z.array(block)]).optional(),
      }),
    ])
    .optional(),
  /** Of a `stream_event`: a piece of the message being written. */
  event: z
    .object({
      type: z.string(),
      index: z.number().optional(),
      message: z.object({ id: z.string() }).optional(),
      delta: z
        .object({ type: z.string().optional(), text: z.string().optional() })
        .optional(),
    })
    .optional(),
  error: z.unknown().optional(),
  is_error: z.boolean().optional(),
  result: z.string().optional(),
});

type Block = z.infer<typeof block>;

export function claudeReader(): Reader {
  let messageId = "";
  /** The texts written in pieces whose whole block has not arrived. */
  let pieced: string[] = [];

  const read = (raw: unknown, entries: Entries) => {
    const event = claudeEvent.parse(raw);
    // The subagent's own entry stands for all that happens inside it.
    if (event.parent_tool_use_id) return;
    const message =
      typeof event.message === "object" ? event.message : undefined;
    const blocks = Array.isArray(message?.content) ? message.content : [];

    if (event.type === "system" && event.subtype === "init") {
      entries.newTurn();
      pieced = [];
    } else if (event.type === "stream_event" && event.event) {
      const piece = event.event;
      if (piece.message) messageId = piece.message.id;
      if (piece.delta?.type !== "text_delta") return;
      const id = `${messageId}-${piece.index}`;
      const before = entries.get(id);
      if (!before) pieced.push(id);
      const text = before?.kind === "message" ? before.text : "";
      entries.put({
        id,
        kind: "message",
        text: text + (piece.delta.text ?? ""),
      });
    } else if (event.type === "assistant") {
      for (const [index, part] of blocks.entries()) {
        if (event.error) {
          entries.fail(part.text ?? String(event.error));
        } else if (part.type === "text" && part.text) {
          // It takes the place of its own pieces.
          const id = pieced.shift() ?? `${message?.id}-whole-${index}`;
          entries.put({ id, kind: "message", text: part.text });
        } else if (part.type === "tool_use") {
          call(part, entries);
        }
      }
    } else if (event.type === "user") {
      for (const part of blocks) {
        if (part.type === "tool_result") result(part, entries);
      }
    } else if (event.type === "result" && event.is_error) {
      entries.fail(event.result ?? event.subtype ?? "");
    }
  };

  return {
    read,
    interrupt: () => {
      // Their whole blocks will not come.
      pieced = [];
    },
  };
}

/** Tools that only read are left out: the list of entries is small. */
function call({ id = "", name, input = {} }: Block, entries: Entries) {
  const state = "running";
  if (name === "Bash") {
    const command = input.command ?? "";
    entries.put({ id, kind: "command", command, state });
  } else if (name === "Edit" || name === "Write") {
    const path = input.file_path ?? "";
    const change = name === "Edit" ? "update" : undefined;
    entries.put({ id, kind: "edit", path, change, state });
  } else if (name === "Agent") {
    entries.put({ id, kind: "subagent", task: input.description });
  }
}

function result(
  { tool_use_id = "", content = [], is_error }: Block,
  entries: Entries,
) {
  const entry = entries.get(tool_use_id);
  // After a stop, what comes back is the SDK's word to the agent, not output.
  if (!entry || !("state" in entry) || entry.state === "stopped") return;
  const state = is_error ? "failed" : "done";
  // An edit that worked has nothing to add to its path.
  if (entry.kind === "edit" && state === "done") {
    entries.put({ ...entry, state });
    return;
  }
  const output =
    typeof content === "string"
      ? content
      : content.map((part) => part.text ?? "").join("\n");
  entries.put({ ...entry, state, output });
}
