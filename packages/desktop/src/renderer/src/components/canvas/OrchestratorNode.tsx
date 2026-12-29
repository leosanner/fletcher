import type { Run } from "@fletcher/core";
import type { Node, NodeProps } from "@xyflow/react";
import { modelName } from "./format";

export type OrchestratorNodeType = Node<Run["orchestrator"], "orchestrator">;

export function OrchestratorNode({ data }: NodeProps<OrchestratorNodeType>) {
  return (
    <div className="flex items-center gap-2.5 whitespace-nowrap">
      <span className="text-title">Orchestrator</span>
      <span className="font-mono text-mono-small text-text-muted">
        {modelName(data.model)}
      </span>
      <span className="ml-auto font-mono text-mono-small text-text-muted">
        {data.verdict ?? "No verdict yet"}
      </span>
    </div>
  );
}
