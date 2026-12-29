import type { Step } from "@fletcher/core";
import type { Node, NodeProps } from "@xyflow/react";
import { StatusIcon } from "../StatusIcon";
import { statusWords } from "../status";

export type StepNodeType = Node<{ step: Step; last: boolean }, "step">;

/** What the line under a step's name says. */
function describe({ status, summary }: Step) {
  if (status === "blocked") return "Not yet";
  return [statusWords[status], summary].filter(Boolean).join(" · ");
}

export function StepNode({ data: { step, last } }: NodeProps<StepNodeType>) {
  const muted = step.status === "blocked" || step.status === "skipped";

  return (
    <div className="flex gap-3 py-1.5 whitespace-nowrap">
      <div className="pt-1">
        <StatusIcon status={step.status} />
      </div>
      <div className="flex flex-col gap-px">
        <span className={`text-title ${muted ? "text-text-muted" : ""}`}>
          {step.name}
        </span>
        <span className="font-mono text-mono-small text-text-muted">
          {describe(step)}
        </span>
      </div>
      {/* The line to the next step, from under this icon. */}
      {!last && (
        <span
          aria-hidden
          className="absolute top-7 left-1.25 h-13.5 w-px bg-border-hairline"
        />
      )}
    </div>
  );
}
