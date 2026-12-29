import {
  type Run,
  type Step,
  type WaitingItem,
  waitingItems,
} from "@fletcher/core";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { useRef, useState } from "react";
import { useAppStore } from "../store";
import { StatusMark } from "./StatusMark";
import { ticketWord } from "./status";

const approvals: Partial<Record<Step["name"], string>> = {
  Questions: "Answer the questions",
  PRD: "Approve the PRD",
  Tickets: "Approve the ticket map",
};

/** What the list says of one thing that waits. */
function describe(run: Run, item: WaitingItem) {
  if (item.kind === "step") return approvals[item.name] ?? item.name;
  const ticket = run.tickets.find((one) => one.number === item.number);
  const why = item.permission
    ? " · Permission request"
    : ticket?.problem
      ? ` · ${ticketWord(ticket)}`
      : "";
  return `#${item.number} ${item.title}${why}`;
}

/**
 * How much of the run waits for the developer. It leads to the one thing that
 * does, or lists them to choose from.
 */
export function WaitingCounter({ run }: { run: Run }) {
  const jumpTo = useAppStore((state) => state.jumpTo);
  const [open, setOpen] = useState(false);
  const chose = useRef(false);
  const items = waitingItems(run);
  if (items.length === 0) return null;
  const several = items.length > 1;

  return (
    // Modal, it would hold the focus that the details are about to take.
    // The button is the same one for one item, so that it keeps the focus.
    <Menu.Root
      modal={false}
      open={open && several}
      onOpenChange={(next) => {
        if (next && !several) jumpTo(items[0]);
        else setOpen(next);
      }}
    >
      <Menu.Trigger asChild>
        <button
          type="button"
          // With one item there is no list to announce.
          aria-haspopup={several ? "menu" : undefined}
          className="ml-3 flex shrink-0 items-center gap-2 text-label"
        >
          <StatusMark status="waiting" />
          {items.length} waiting for you
        </button>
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
              key={describe(run, item)}
              onSelect={() => {
                chose.current = true;
                jumpTo(item);
              }}
              className="cursor-pointer px-3 py-2 text-label data-highlighted:bg-border-hairline"
            >
              {describe(run, item)}
            </Menu.Item>
          ))}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
