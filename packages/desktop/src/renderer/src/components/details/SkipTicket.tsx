import { type Run, skippedWith, type Ticket } from "@fletcher/core";
import * as Dialog from "@radix-ui/react-alert-dialog";
import { useRef } from "react";
import { useAppStore } from "../../store";
import { Button } from "../Button";

/** Skips a ticket, after naming all that is skipped with it. */
export function SkipTicket({ run, ticket }: { run: Run; ticket: Ticket }) {
  const skip = useAppStore((state) => state.skipTicket);
  const confirmed = useRef(false);
  const others = skippedWith(run, ticket.number).flatMap((number) =>
    run.tickets.filter((one) => one.number === number),
  );
  const count = others.length + 1;

  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <Button variant="outlined" className="flex-1">
          Skip ticket
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-20 bg-bg-base/80" />
        <Dialog.Content
          // The button that opened it is gone once it is confirmed.
          onCloseAutoFocus={(event) => {
            if (confirmed.current) event.preventDefault();
            confirmed.current = false;
          }}
          className="fixed top-1/2 left-1/2 z-20 flex max-h-[80vh] w-100 -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto border border-border-muted bg-bg-base p-6"
        >
          <Dialog.Title className="text-heading">
            Skip #{ticket.number} {ticket.title}?
          </Dialog.Title>
          <Dialog.Description className="text-text-muted">
            {others.length
              ? "These tickets depend on it and are skipped too:"
              : "No other ticket depends on it."}
          </Dialog.Description>
          {others.length > 0 && (
            <ul aria-label="Also skipped" className="flex flex-col gap-1">
              {others.map((one) => (
                <li key={one.number}>
                  #{one.number} {one.title}
                </li>
              ))}
            </ul>
          )}
          <p className="text-text-muted">
            Skipped tickets stay open on GitHub and are listed in the PR.
          </p>
          <div className="flex justify-end gap-2">
            <Dialog.Cancel asChild>
              <Button variant="outlined">Cancel</Button>
            </Dialog.Cancel>
            <Dialog.Action asChild>
              <Button
                variant="filled"
                onClick={() => {
                  confirmed.current = true;
                  skip(run.id, ticket.number);
                }}
              >
                Skip {count} {count === 1 ? "ticket" : "tickets"}
              </Button>
            </Dialog.Action>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
