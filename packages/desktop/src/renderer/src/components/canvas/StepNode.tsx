import type { Step } from "@fletcher/core";
import type { Node, NodeProps } from "@xyflow/react";
import { StatusIcon } from "../StatusIcon";
import { statusWords } from "../status";
import { SelectButton } from "./SelectButton";

export type StepNodeType = Node<
  { step: Step; last: boolean; stopped: boolean },
  "step"
>;

/** What the line under a step's name says. */
function describe({ status, summary }: Step, stopped: boolean) {
  if (status === "blocked") return "Not yet";
  // "Waiting for you" beside a summary is wider than the step.
  let word = status === "waiting" && summary ? "Waiting" : statusWords[status];
  if (status === "failed" && stopped) word = "Stopped";
  return [word, summary].filter(Boolean).join(" · ");
}

export function StepNode({
  data: { step, last, stopped },
}: NodeProps<StepNodeType>) {
  const muted = step.status === "blocked" || step.status === "skipped";

  return (
    <div className="whitespace-nowrap">
      {/* Under the words, so that its background marks the selected step. */}
      <SelectButton
        item={{ kind: "step", name: step.name }}
        label={step.name}
        className="-top-0.75 -left-3 h-13 w-45 aria-pressed:bg-bg-raised"
      />
      <div className="pointer-events-none relative flex gap-3 py-1.5">
        <div className="pt-1">
          <StatusIcon status={step.status} />
        </div>
        <div className="flex flex-col gap-px">
          <span className={`text-title ${muted ? "text-text-muted" : ""}`}>
            {step.name}
          </span>
          <span className="font-mono text-mono-small text-text-muted">
            {describe(step, stopped)}
          </span>
        </div>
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
