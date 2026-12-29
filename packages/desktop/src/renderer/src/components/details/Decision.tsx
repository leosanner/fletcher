import { type Run, skippedWith, type Ticket } from "@fletcher/core";
import { useId } from "react";
import { ticketKey, useAppStore } from "../../store";
import { Button } from "../Button";
import { SkipTicket } from "./SkipTicket";
import { StopRunButton } from "./StopRunButton";
import { listNumbers } from "./tickets";
import { WaitingTitle } from "./WaitingTitle";

/** What waits for this ticket, and what goes on without it. */
function consequences(run: Run, ticket: Ticket) {
  const waiting = skippedWith(run, ticket.number);
  const running = run.tickets
    .filter((one) => one.status === "running")
    .map((one) => one.number);
  const waits = waiting.length
    ? `${listNumbers(waiting)} ${waiting.length === 1 ? "waits" : "wait"} for this ticket.`
    : "No other ticket waits for this one.";
  if (!running.length) return waits;
  return `${waits} ${listNumbers(running)} ${running.length === 1 ? "keeps" : "keep"} running.`;
}

/** The choices for a ticket that was rejected twice, or stopped. */
export function Decision({ run, ticket }: { run: Run; ticket: Ticket }) {
  const { number } = ticket;
  const note = useAppStore(
    (state) => state.attemptNotes[ticketKey(run.id, number)] ?? "",
  );
  const write = useAppStore((state) => state.setAttemptNote);
  const tryAgain = useAppStore((state) => state.tryAgain);
  const id = useId();

  return (
    <section aria-label="Decision" className="flex flex-col gap-3">
      <WaitingTitle>What should happen next?</WaitingTitle>
      <p className="text-text-muted">{consequences(run, ticket)}</p>
      <label htmlFor={id} className="sr-only">
        Note for the next attempt
      </label>
      <textarea
        id={id}
        value={note}
        placeholder="Add a note for the next attempt"
        onChange={(event) => write(run.id, number, event.target.value)}
        className="h-18 shrink-0 resize-none bg-bg-raised px-3 py-2.5 placeholder:text-text-muted"
      />
      <Button variant="filled" onClick={() => tryAgain(run.id, number)}>
        Try again
      </Button>
      <div className="flex gap-2">
        <SkipTicket run={run} ticket={ticket} />
        <StopRunButton runId={run.id} className="flex-1" />
      </div>
    </section>
  );
}
