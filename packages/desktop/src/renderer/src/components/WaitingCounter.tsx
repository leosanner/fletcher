import { type Run, type WaitingItem, waitingItems } from "@fletcher/core";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { type ComponentProps, useRef } from "react";
import { useAppStore } from "../store";
import { StatusMark } from "./StatusMark";

const approvals: Partial<Record<string, string>> = {
  Questions: "Answer the questions",
  PRD: "Approve the PRD",
  Tickets: "Approve the ticket map",
};

/** What the list says of one thing that waits. */
function describe(item: WaitingItem) {
  if (item.kind === "step") return approvals[item.name] ?? item.name;
  const why = item.permission ? " · Permission request" : "";
  return `#${item.number} ${item.title}${why}`;
}

/**
 * How much of the run waits for the developer. It leads to the one thing that
 * does, or lists them to choose from.
 */
export function WaitingCounter({ run }: { run: Run }) {
  const jumpTo = useAppStore((state) => state.jumpTo);
  const chose = useRef(false);
  const items = waitingItems(run);
  if (items.length === 0) return null;
  const label = `${items.length} waiting for you`;

  if (items.length === 1) {
    return <Counter label={label} onClick={() => jumpTo(items[0])} />;
  }

  return (
    // Modal, it would hold the focus that the details are about to take.
    <Menu.Root modal={false}>
      <Menu.Trigger asChild>
        <Counter label={label} />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          align="end"
          sideOffset={8}
          className="z-20 max-w-90 border border-border-muted bg-bg-raised"
          // The focus goes to what was chosen, and not back to the counter.
          onCloseAutoFocus={(event) => {
            if (chose.current) event.preventDefault();
            chose.current = false;
          }}
        >
          {items.map((item) => (
            <Menu.Item
              key={describe(item)}
              onSelect={() => {
                chose.current = true;
                jumpTo(item);
              }}
              className="cursor-pointer px-3 py-2 text-label data-highlighted:bg-border-hairline"
            >
              {describe(item)}
            </Menu.Item>
          ))}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

function Counter({
  label,
  ...props
}: ComponentProps<"button"> & { label: string }) {
  return (
    <button
      type="button"
      className="ml-3 flex shrink-0 items-center gap-2 text-label"
      {...props}
    >
      <StatusMark status="waiting" />
      {label}
    </button>
  );
}
