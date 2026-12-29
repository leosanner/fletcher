import type { Prd, Run } from "@fletcher/core";
import { useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useAppStore } from "../../store";
import { Button } from "../Button";
import { modelName } from "../canvas/format";
import { ApprovalTitle } from "./ApprovalTitle";
import { type Fact, FactList } from "./facts";
import { nothingOnGitHub } from "./github";

/** The PRD in full, and beside it its approval while it waits. */
export function PrdResult({ run, prd }: { run: Run; prd: Prd }) {
  // Collapsed, there is no room for the two side by side.
  const expanded = useAppStore((state) => state.detailsExpanded);
  const waiting =
    run.steps.find((step) => step.name === "PRD")?.status === "waiting";
  const [notice, setNotice] = useState("");
  const facts: Fact[] = [
    { label: "Issue", value: `#${prd.spec}` },
    { label: "Milestone", value: run.title },
    { label: "Written by", value: modelName(prd.model) },
  ];

  return (
    <div
      className={
        expanded
          ? "grid grid-cols-[minmax(0,620px)_minmax(200px,1fr)] items-start gap-12"
          : "flex flex-col gap-8"
      }
    >
      <div className="flex flex-col gap-5.5">
        {prd.sections.map(({ title, text }) => (
          <section key={title} className="flex flex-col gap-1.5">
            <h3 className="text-title">{title}</h3>
            {typeof text === "string" ? (
              <p>{text}</p>
            ) : (
              <ol className="list-inside list-decimal">
                {text.map((item, index) => (
                  // Two may read the same, and none ever moves.
                  // biome-ignore lint/suspicious/noArrayIndexKey: see above.
                  <li key={index}>{item}</li>
                ))}
              </ol>
            )}
          </section>
        ))}
      </div>
      <div className="flex flex-col gap-3.5">
        {waiting && <Approval runId={run.id} provider={prd.model.provider} />}
        <div className="border-border-hairline border-t pt-4.5">
          <FactList label="About the PRD" facts={facts} />
        </div>
        <Button
          variant="text"
          className="w-fit"
          onClick={() => setNotice(nothingOnGitHub)}
        >
          Open on GitHub
        </Button>
        <p role="status" className="text-text-muted empty:hidden">
          {notice}
        </p>
      </div>
    </div>
  );
}

function Approval({ runId, provider }: { runId: string; provider: string }) {
  const approve = useAppStore((state) => state.approvePrd);
  const note = useAppStore((state) => state.changeNotes[runId]);
  const write = useAppStore((state) => state.setChangeNote);
  const send = useAppStore((state) => state.sendChangeNote);
  const ask = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  const writing = note !== undefined;

  const cancel = () => {
    // The button has to be there to take the focus.
    flushSync(() => write(runId, undefined));
    ask.current?.focus();
  };

  return (
    <section className="flex flex-col gap-3.5">
      <ApprovalTitle>Approve the PRD?</ApprovalTitle>
      <p className="text-text-muted">
        Next, {provider} splits it into tickets.
      </p>
      <Button variant="filled" onClick={() => approve(runId)}>
        Approve
      </Button>
      {writing ? (
        <form
          className="flex flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            send(runId);
          }}
        >
          <label htmlFor={id} className="text-label">
            What should change?
          </label>
          <textarea
            ref={field}
            id={id}
            value={note}
            onChange={(event) => write(runId, event.target.value)}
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
            flushSync(() => write(runId, ""));
            field.current?.focus();
          }}
        >
          Ask for changes
        </Button>
      )}
    </section>
  );
}
