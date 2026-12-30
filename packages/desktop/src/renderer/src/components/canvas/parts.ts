import {
  layoutTicketMap,
  openBlockers,
  type Run,
  readyTickets,
  stepStatus,
  ticketRows,
} from "@fletcher/core";
import type { LinkEdgeType } from "./LinkEdge";
import type { OrchestratorNodeType } from "./OrchestratorNode";
import type { StepNodeType } from "./StepNode";
import type { TicketNodeType } from "./TicketNode";

export type CanvasNode = StepNodeType | OrchestratorNodeType | TicketNodeType;

/** The sizes and places of the design. */
const card = { width: 270, height: 90, columnGap: 60, rowGap: 72 };
const steps = { x: 28, y: 30, pitch: 76, width: 180, height: 45 };
/** The area right of the steps, where the ticket map is centered. */
const map = { x: 244, y: 96, width: 600 };
const orchestrator = { y: 36, height: 18 };

/** What never changes about a node: it is only looked at. */
const fixed = { draggable: false, connectable: false, selectable: false };

/** React Flow would otherwise let no click reach a node it cannot select. */
const clickable = { pointerEvents: "all" as const };

/** "Implementation" counts its tickets; the other steps say what they have. */
function withProgress(run: Run) {
  const done = run.tickets.filter((ticket) => ticket.status === "done").length;
  return run.steps.map((step) =>
    step.name === "Implementation"
      ? { ...step, summary: `${done} of ${run.tickets.length} done` }
      : step,
  );
}

/** Such as "#13 -> (#14, #15)". */
function order(run: Run) {
  return ticketRows(run.tickets)
    .map((row) => {
      const names = row.map((number) => `#${number}`).join(", ");
      return row.length > 1 ? `(${names})` : names;
    })
    .join(" -> ");
}

/** Whether the ticket map waits to be approved. */
export const isProposed = (run: Run) =>
  stepStatus(run, "Tickets") === "waiting";

/** A run as the nodes and edges of the canvas. */
export function canvasParts(run: Run): {
  nodes: CanvasNode[];
  edges: LinkEdgeType[];
} {
  const layout = layoutTicketMap(run.tickets, card);
  // A map wider than its area grows to the right, away from the steps.
  const left = map.x + Math.max(0, (map.width - layout.width) / 2);

  const stepNodes = withProgress(run).map(
    (step, index): StepNodeType => ({
      ...fixed,
      id: step.name,
      type: "step",
      style: clickable,
      position: { x: steps.x, y: steps.y + index * steps.pitch },
      width: steps.width,
      height: steps.height,
      ariaRole: "group",
      ariaLabel: `Step ${step.name}`,
      data: {
        step,
        last: index === run.steps.length - 1,
        stopped: run.stopped === true,
      },
    }),
  );
  const proposed = isProposed(run);
  const first = proposed ? readyTickets(run) : [];
  const orchestratorNode: OrchestratorNodeType = {
    ...fixed,
    id: "orchestrator",
    type: "orchestrator",
    position: { x: map.x, y: orchestrator.y },
    width: Math.max(map.width, layout.width),
    height: orchestrator.height,
    ariaRole: "group",
    ariaLabel: proposed ? "Ticket map" : "Orchestrator",
    data: {
      ...run.orchestrator,
      proposed: proposed
        ? { order: order(run), count: run.tickets.length }
        : undefined,
    },
  };
  const ticketNodes = run.tickets.map((ticket): TicketNodeType => {
    const place = layout.tickets.find((one) => one.number === ticket.number);
    return {
      ...fixed,
      id: String(ticket.number),
      type: "ticket",
      style: clickable,
      position: { x: left + (place?.x ?? 0), y: map.y + (place?.y ?? 0) },
      width: card.width,
      height: card.height,
      ariaRole: "article",
      ariaLabel: `#${ticket.number} ${ticket.title}`,
      data: {
        ticket,
        openBlockers: openBlockers(run, ticket),
        startsFirst: first.includes(ticket.number),
      },
    };
  });
  const edges = layout.links.map(
    ({ from, to, points }): LinkEdgeType => ({
      id: `${from}-${to}`,
      type: "link",
      source: String(from),
      target: String(to),
      selectable: false,
      ariaRole: "img",
      ariaLabel: `#${from} blocks #${to}`,
      data: {
        points: points.map(({ x, y }) => ({ x: left + x, y: map.y + y })),
        // What waits for a ticket that starts first is what comes next.
        satisfied:
          first.includes(from) ||
          !ticketNodes.some(
            ({ data }) =>
              data.ticket.number === to && data.openBlockers.includes(from),
          ),
      },
    }),
  );

  return {
    nodes: [
      ...stepNodes,
      ...(run.tickets.length > 0 ? [orchestratorNode] : []),
      ...ticketNodes,
    ],
    edges,
  };
}
