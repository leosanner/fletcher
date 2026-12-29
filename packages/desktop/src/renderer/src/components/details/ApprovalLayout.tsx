import type { ReactNode } from "react";
import { useAppStore } from "../../store";

/** A column to read or fill in, and a narrower one beside it. */
export const twoColumns =
  "grid grid-cols-[minmax(0,620px)_minmax(200px,1fr)] items-start gap-12";

/** What is to be read, and beside it what to do about it. */
export function ApprovalLayout({
  children,
  aside,
}: {
  children: ReactNode;
  aside: ReactNode;
}) {
  // Collapsed, there is no room for the two side by side.
  const expanded = useAppStore((state) => state.detailsExpanded);

  return (
    <div className={expanded ? twoColumns : "flex flex-col gap-8"}>
      {children}
      <div className="flex flex-col gap-3.5">{aside}</div>
    </div>
  );
}
