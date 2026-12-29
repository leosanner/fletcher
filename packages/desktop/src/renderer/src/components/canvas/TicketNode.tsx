import type { Ticket } from "@fletcher/core";
import { Handle, type Node, type NodeProps, Position } from "@xyflow/react";
import { StatusIcon } from "../StatusIcon";
import { ticketWord } from "../status";
import { duration, modelName } from "./format";
import { SelectButton, useIsSelected } from "./SelectButton";

export type TicketNodeType = Node<
  { ticket: Ticket; openBlockers: number[]; startsFirst: boolean },
  "ticket"
>;

export function TicketNode({
  data: { ticket, openBlockers, startsFirst },
}: NodeProps<TicketNodeType>) {
  const waiting = ticket.status === "waiting";
  const blocked = ticket.status === "blocked";
  const skipped = ticket.status === "skipped";
  const item = { kind: "ticket" as const, number: ticket.number };
  const selected = useIsSelected(item);

  return (
    <div
      className={`flex size-full flex-col gap-2 border px-3.5 pt-3 pb-3.5 ${
        waiting ? "border-status-waiting" : "border-border-hairline"
      } ${skipped ? "border-dashed" : ""} ${waiting || selected ? "bg-bg-raised" : "bg-bg-base"}`}
    >
      {/* React Flow draws a link only between handles. Nothing is connected by hand. */}
      <Handle
        type="target"
        position={Position.Top}
        isConnectable={false}
        className="invisible"
      />
      <div className="flex items-center gap-1.75 whitespace-nowrap font-mono text-mono-small text-text-muted">
        <StatusIcon status={ticket.status} />
        <span className={`mr-auto ${waiting ? "text-status-waiting" : ""}`}>
          {startsFirst ? "Starts first" : ticketWord(ticket)}
        </span>
        {blocked && !startsFirst && openBlockers.length > 0 && (
          <span className="truncate">
            by {openBlockers.map((number) => `#${number}`).join(", ")}
          </span>
        )}
        {!blocked && ticket.work && (
          <span>{duration(ticket.work.seconds)}</span>
        )}
      </div>
      <span
        title={ticket.title}
        className={`truncate text-title ${
          blocked || skipped ? "text-text-muted" : ""
        } ${skipped ? "line-through" : ""}`}
      >
        {ticket.title}
      </span>
      <div className="flex gap-2.5 whitespace-nowrap font-mono text-mono-small text-text-muted">
        <span>#{ticket.number}</span>
        <span className="truncate">{modelName(ticket.model)}</span>
      </div>
      <Handle
        type="source"
        position={Position.Bottom}
        isConnectable={false}
        className="invisible"
      />
      <SelectButton
        item={item}
        label={`#${ticket.number}`}
        className="inset-0"
      />
    </div>
  );
}
