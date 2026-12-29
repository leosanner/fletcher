import { StatusMark } from "../StatusMark";

/** The title of what waits for the developer to decide. */
export function WaitingTitle({ children }: { children: string }) {
  return (
    <h3 className="flex items-center gap-2 text-label">
      <StatusMark status="waiting" />
      {children}
    </h3>
  );
}
