import { z } from "zod";
import type { ActionState, Entries, Reader } from "./entries";

/** Only what is read of the Codex SDK's events. */
const codexEvent = z.object({
  type: z.string(),
  item: z
    .object({
      id: z.string(),
      type: z.string(),
      text: z.string().optional(),
      command: z.string().optional(),
      aggregated_output: z.string().optional(),
      status: z.string().optional(),
      changes: z
        .array(
          z.object({
            path: z.string(),
            kind: z.enum(["add", "update", "delete"]),
          }),
        )
        .optional(),
      tool: z.string().optional(),
    })
    .optional(),
  message: z.string().optional(),
  error: z.object({ message: z.string() }).optional(),
});

const states: Record<string, ActionState> = {
  in_progress: "running",
  completed: "done",
  failed: "failed",
};

/**
 * A command and a file change come inside a `tool_call`, which is passed over
 * so that each is shown once.
 */
export function codexReader(): Reader {
  let turn = 0;

  const read = (raw: unknown, entries: Entries) => {
    const event = codexEvent.parse(raw);
    if (event.type === "turn.started") {
      // Item ids start again in each turn.
      turn++;
      entries.newTurn();
    } else if (event.type === "error" || event.type === "turn.failed") {
      entries.fail(event.error?.message ?? event.message ?? "");
    }
    const item = event.item;
    if (!item) return;
    const id = `${turn}-${item.id}`;
    /** What was stopped stays so, whatever arrives for it later. */
    const stateOf = (entryId: string): ActionState => {
      const before = entries.get(entryId);
      if (before && "state" in before && before.state === "stopped") {
        return "stopped";
      }
      return states[item.status ?? ""] ?? "running";
    };

    if (item.type === "agent_message") {
      entries.put({ id, kind: "message", text: item.text ?? "" });
    } else if (item.type === "command_execution") {
      const output = item.aggregated_output;
      entries.put({
        id,
        kind: "command",
        command: item.command ?? "",
        state: stateOf(id),
        ...(output ? { output } : {}),
      });
    } else if (item.type === "file_change") {
      for (const [index, { path, kind }] of (item.changes ?? []).entries()) {
        const changeId = `${id}-${index}`;
        const state = stateOf(changeId);
        entries.put({ id: changeId, kind: "edit", path, change: kind, state });
      }
    } else if (item.type === "collab_tool_call") {
      // Waiting for a subagent is not another one.
      if (item.tool === "spawn_agent") entries.put({ id, kind: "subagent" });
    }
  };

  return { read };
}
