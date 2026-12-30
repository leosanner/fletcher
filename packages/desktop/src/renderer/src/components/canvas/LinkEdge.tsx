import type { Point } from "@fletcher/core";
import type { Edge, EdgeProps } from "@xyflow/react";

export type LinkEdgeType = Edge<
  { points: Point[]; satisfied: boolean },
  "link"
>;

/**
 * A blocking link along the route core gave it, dashed while the blocker is not
 * done, with an arrow into the ticket it blocks.
 */
export function LinkEdge({ data }: EdgeProps<LinkEdgeType>) {
  if (!data) return null;
  const line = data.points.map(({ x, y }) => `${x} ${y}`).join(" L ");
  const end = data.points[data.points.length - 1];

  return (
    <g className="fill-none stroke-border-muted">
      <path
        d={`M ${line}`}
        strokeDasharray={data.satisfied ? undefined : "3 3"}
      />
      <path d={`M ${end.x - 4} ${end.y - 4} l 4 4 l 4 -4`} />
    </g>
  );
}
