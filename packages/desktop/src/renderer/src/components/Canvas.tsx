import type { Run } from "@fletcher/core";
import { ReactFlow, ReactFlowProvider, useReactFlow } from "@xyflow/react";
import { type KeyboardEvent, useMemo } from "react";
import { Button } from "./Button";
import { LinkEdge } from "./canvas/LinkEdge";
import { OrchestratorNode } from "./canvas/OrchestratorNode";
import { canvasParts } from "./canvas/parts";
import { StepNode } from "./canvas/StepNode";
import { TicketNode } from "./canvas/TicketNode";

const nodeTypes = {
  step: StepNode,
  orchestrator: OrchestratorNode,
  ticket: TicketNode,
};
const edgeTypes = { link: LinkEdge };

/** How far one press of an arrow key moves the view. */
const panStep = 80;
const arrows: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
const zoom = { min: 0.1, max: 2 };

/** The picture of a run: its steps, its orchestrator and its ticket map. */
export function Canvas({ run }: { run: Run }) {
  return (
    <ReactFlowProvider>
      <RunCanvas run={run} />
    </ReactFlowProvider>
  );
}

function RunCanvas({ run }: { run: Run }) {
  const flow = useReactFlow();
  const { nodes, edges } = useMemo(() => canvasParts(run), [run]);
  const fit = () => flow.fitView({ padding: "24px", maxZoom: 1 });

  const onKeyDown = (event: KeyboardEvent) => {
    // The buttons on the canvas keep their own keys.
    if (event.target !== event.currentTarget) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const arrow = arrows[event.key];
    if (arrow) {
      const view = flow.getViewport();
      flow.setViewport({
        ...view,
        x: view.x - arrow[0] * panStep,
        y: view.y - arrow[1] * panStep,
      });
    } else if (event.key === "+" || event.key === "=") flow.zoomIn();
    else if (event.key === "-") flow.zoomOut();
    else if (event.key === "0") fit();
    else return;
    event.preventDefault();
  };

  return (
    <section
      aria-label="Canvas"
      // biome-ignore lint/a11y/noNoninteractiveTabindex: it takes the keys that pan and zoom.
      tabIndex={0}
      onKeyDown={onKeyDown}
      className="relative min-h-0 flex-1 focus-visible:-outline-offset-1"
    >
      {/* Before the flow, so that Tab reaches them before its attribution. */}
      <div className="absolute bottom-4 left-4 z-10 flex gap-2">
        <Button
          variant="outlined"
          aria-label="Zoom out"
          className="bg-bg-base"
          onClick={() => flow.zoomOut()}
        >
          −
        </Button>
        <Button
          variant="outlined"
          aria-label="Zoom in"
          className="bg-bg-base"
          onClick={() => flow.zoomIn()}
        >
          +
        </Button>
        <Button
          variant="outlined"
          aria-label="Fit the run"
          className="bg-bg-base"
          onClick={fit}
        >
          Fit
        </Button>
      </div>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        minZoom={zoom.min}
        maxZoom={zoom.max}
        nodesDraggable={false}
        nodesConnectable={false}
        nodesFocusable={false}
        edgesFocusable={false}
        elementsSelectable={false}
        disableKeyboardA11y
        deleteKeyCode={null}
        selectionKeyCode={null}
      />
    </section>
  );
}
