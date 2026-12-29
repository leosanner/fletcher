const colors = {
  done: "bg-status-done",
  running: "bg-status-running",
  waiting: "bg-status-waiting",
};

/** The small square of a status. Put words next to it: color is not enough. */
export function StatusMark({ status }: { status: keyof typeof colors }) {
  return <span aria-hidden className={`size-1.5 shrink-0 ${colors[status]}`} />;
}
