import type { Run } from "@fletcher/core";
import type { Node, NodeProps } from "@xyflow/react";
import { modelName } from "./format";

export type OrchestratorNodeType = Node<
  Run["orchestrator"] & {
    /** A map that waits to be approved is named instead: nothing is judged. */
    proposed?: { order: string; count: number };
  },
  "orchestrator"
>;

export function OrchestratorNode({ data }: NodeProps<OrchestratorNodeType>) {
  const { proposed } = data;
  const tickets = proposed?.count === 1 ? "ticket" : "tickets";

  return (
    <div className="flex items-center gap-2.5 whitespace-nowrap">
      <span className="text-title">
        {proposed ? "Ticket map" : "Orchestrator"}
      </span>
      <span className="truncate font-mono text-mono-small text-text-muted">
        {proposed ? proposed.order : modelName(data.model)}
      </span>
      <span className="ml-auto font-mono text-mono-small text-text-muted">
        {proposed
          ? `${proposed.count} ${tickets}`
          : (data.verdict ?? "No verdict yet")}
      </span>
    </div>
  );
}
