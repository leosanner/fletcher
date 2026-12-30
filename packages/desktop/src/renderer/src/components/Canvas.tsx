import type { Run } from "@fletcher/core";
import {
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useReactFlowStoreApi,
  useViewportStore,
} from "@xyflow/react";
import {
  type FocusEvent,
  type KeyboardEvent,
  type Ref,
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
} from "react";
import { selectionId, useAppStore } from "../store";
import { Button } from "./Button";
import { LinkEdge } from "./canvas/LinkEdge";
import { OrchestratorNode } from "./canvas/OrchestratorNode";
import { type CanvasNode, canvasParts, isProposed } from "./canvas/parts";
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
/** How close to the edge of the canvas something brought into view may end. */
const margin = 24;

/** How far to move so that `start` to `end` lies within `0` to `length`. */
function shift(start: number, end: number, length: number) {
  if (start >= 0 && end <= length) return 0;
  // What does not fit shows its start.
  return Math.max(margin - start, Math.min(0, length - margin - end));
}

/** The picture of a run: its steps, its orchestrator and its ticket map. */
export function Canvas(props: { run: Run; ref: Ref<HTMLElement> }) {
  return (
    <ReactFlowProvider>
      <RunCanvas {...props} />
    </ReactFlowProvider>
  );
}

function RunCanvas({ run, ref }: { run: Run; ref: Ref<HTMLElement> }) {
  const flow = useReactFlow();
  const parts = useMemo(() => canvasParts(run), [run]);
  const expanded = useAppStore((state) => state.detailsExpanded);
  // Expanded details leave room for the steps alone.
  const { nodes, edges } = useMemo(
    () =>
      expanded
        ? {
            nodes: parts.nodes.filter((node) => node.type === "step"),
            edges: [],
          }
        : parts,
    [parts, expanded],
  );
  useStepsInView(expanded);
  const reveal = useReveal(parts.nodes);
  const selected = useAppStore((state) =>
    state.selection ? selectionId(state.selection) : null,
  );
  const width = useViewportStore((state) => state.width);
  const { optionsStore } = useReactFlowStoreApi();
  const proposed = isProposed(run);
  const fit = () => flow.fitView({ padding: "24px", maxZoom: 1 });
  // A map is approved as a whole, so all of it is brought into view.
  const fitProposed = useEffectEvent(() => {
    // Until the flow has read a new width, its own is of no use.
    const flowNode = optionsStore.getState().domNode;
    if (!proposed || expanded || flowNode?.clientWidth !== width) return;
    const view = flow.getViewport();
    const hidden = parts.nodes.some(({ position, ...node }) => {
      const left = view.x + position.x * view.zoom;
      const top = view.y + position.y * view.zoom;
      return (
        left < 0 ||
        top < 0 ||
        left + (node.width ?? 0) * view.zoom > width ||
        top + (node.height ?? 0) * view.zoom > flowNode.clientHeight
      );
    });
    if (hidden) fit();
  });
  const revealSelected = useEffectEvent(() => {
    if (selected) reveal(selected);
  });
  // What is jumped to from off the canvas may be out of view.
  const jumps = useAppStore((state) => state.jumps);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new jump is why to look.
  useEffect(() => {
    revealSelected();
  }, [jumps]);
  // The details take room from the canvas, which may hide what they are about.
  // Only a new width is a reason to look: before it, the old one is read.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new width is why to look again.
  useEffect(() => {
    revealSelected();
  }, [width]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new map or width is why to look again.
  useEffect(() => {
    fitProposed();
  }, [width, proposed]);

  // Tab may reach a part of the run that is out of view.
  const onFocus = (event: FocusEvent) => {
    const item = event.target.getAttribute("data-canvas-item");
    if (item && event.target.matches(":focus-visible")) reveal(item);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    // The buttons on the canvas keep their own keys.
    if (event.target !== event.currentTarget) return;
    // Expanded, the view stays on the steps.
    if (expanded) return;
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
      ref={ref}
      aria-label="Canvas"
      // biome-ignore lint/a11y/noNoninteractiveTabindex: it takes the keys that pan and zoom.
      tabIndex={0}
      onKeyDown={onKeyDown}
      onFocus={onFocus}
      className={`relative min-h-0 focus-visible:-outline-offset-1 ${
        expanded ? "w-53 shrink-0" : "min-w-0 flex-1"
      }`}
    >
      {/* Before the flow, so that Tab reaches them before its attribution.
          The column left beside expanded details has no room for them. */}
      {!expanded && (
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
      )}
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        minZoom={zoom.min}
        maxZoom={zoom.max}
        panOnDrag={!expanded}
        zoomOnScroll={!expanded}
        zoomOnPinch={!expanded}
        zoomOnDoubleClick={!expanded}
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

/** Pans, as little as it takes, until all of a node is on the canvas. */
function useReveal(nodes: CanvasNode[]) {
  const flow = useReactFlow();
  const { viewportStore } = useReactFlowStoreApi();

  return useCallback(
    (id: string) => {
      const node = nodes.find((one) => one.id === id);
      // Expanded, the steps stay where they are and nothing else is drawn.
      if (!node || useAppStore.getState().detailsExpanded) return;
      const view = flow.getViewport();
      const { width, height } = viewportStore.getState();
      const left = view.x + node.position.x * view.zoom;
      const top = view.y + node.position.y * view.zoom;
      const x = shift(left, left + (node.width ?? 0) * view.zoom, width);
      const y = shift(top, top + (node.height ?? 0) * view.zoom, height);
      if (x || y) flow.setViewport({ ...view, x: view.x + x, y: view.y + y });
    },
    [nodes, flow, viewportStore],
  );
}

/** Keeps the steps in place while expanded, then returns to the view left. */
function useStepsInView(expanded: boolean) {
  const flow = useReactFlow();

  useEffect(() => {
    if (!expanded) return;
    const left = flow.getViewport();
    flow.setViewport({ x: 0, y: 0, zoom: 1 });
    return () => {
      flow.setViewport(left);
    };
  }, [expanded, flow]);
}
