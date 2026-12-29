import { useId, useRef } from "react";
import { flushSync } from "react-dom";
import type { ApprovableStep } from "../../steps";
import { changeNoteKey, useAppStore } from "../../store";
import { Button } from "../Button";
import { WaitingTitle } from "./WaitingTitle";

/** Approve what a step made, or ask for changes to it. */
export function ApprovalDecision({
  runId,
  step,
  question,
  next,
}: {
  runId: string;
  step: ApprovableStep;
  question: string;
  /** What approving leads to, as a sentence. */
  next: string;
}) {
  const key = changeNoteKey(runId, step);
  const approve = useAppStore((state) => state.approve);
  const note = useAppStore((state) => state.changeNotes[key]);
  const write = useAppStore((state) => state.setChangeNote);
  const send = useAppStore((state) => state.sendChangeNote);
  const ask = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  const writing = note !== undefined;

  const cancel = () => {
    // The button has to be there to take the focus.
    flushSync(() => write(runId, step, undefined));
    ask.current?.focus();
  };

  return (
    <section className="flex flex-col gap-3.5">
      <WaitingTitle>{question}</WaitingTitle>
      <p className="text-text-muted">{next}</p>
      <Button variant="filled" onClick={() => approve(runId, step)}>
        Approve
      </Button>
      {writing ? (
        <form
          className="flex flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            send(runId, step);
          }}
        >
          <label htmlFor={id} className="text-label">
            What should change?
          </label>
          <textarea
            ref={field}
            id={id}
            value={note}
            onChange={(event) => write(runId, step, event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Escape") return;
              // It leaves the note, and the details stay open.
              event.preventDefault();
              cancel();
            }}
            className="h-24 resize-none bg-bg-raised p-3"
          />
          <div className="flex gap-4">
            <Button type="submit" variant="outlined" disabled={!note.trim()}>
              Send note
            </Button>
            <Button variant="text" onClick={cancel}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <Button
          ref={ask}
          variant="outlined"
          onClick={() => {
            flushSync(() => write(runId, step, ""));
            field.current?.focus();
          }}
        >
          Ask for changes
        </Button>
      )}
    </section>
  );
}
