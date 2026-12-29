import { StatusMark } from "../StatusMark";

/** The question an approval asks. */
export function ApprovalTitle({ children }: { children: string }) {
  return (
    <h3 className="flex items-center gap-2 text-label">
      <StatusMark status="waiting" />
      {children}
    </h3>
  );
}
