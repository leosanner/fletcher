import type { Model, Problem, Run, Ticket } from "@fletcher/core";
import { useId, useState } from "react";
import { useAppStore } from "../../store";
import { Button } from "../Button";
import { ModelDropdown } from "../ModelDropdown";
import { StopRunButton } from "./StopRunButton";
import { WaitingTitle } from "./WaitingTitle";

/** A session that ended with an error, and what can be done about it. */
export function SessionError({
  run,
  ticket,
  problem,
}: {
  run: Run;
  ticket: Ticket;
  problem: Extract<Problem, { kind: "session-error" }>;
}) {
  return (
    <div className="flex min-h-0 flex-col gap-5.5 overflow-y-auto">
      <section aria-label="Session error" className="flex flex-col gap-3">
        <WaitingTitle>The session ended with an error</WaitingTitle>
        <p>{problem.explanation}</p>
        <pre className="whitespace-pre-wrap break-words bg-bg-raised px-2.5 py-2 font-mono text-mono-small">
          {problem.message}
        </pre>
        {!run.stopped && <ModelChoice run={run} ticket={ticket} />}
      </section>
      <section className="flex flex-col gap-2.5 border-border-hairline border-t pt-5">
        <h3 className="text-label">Before the error</h3>
        <p className="text-text-muted">{problem.before}</p>
      </section>
    </div>
  );
}

function ModelChoice({ run, ticket }: { run: Run; ticket: Ticket }) {
  const tryWith = useAppStore((state) => state.tryAgainWithModel);
  const [chosen, setChosen] = useState<Model>();
  const id = useId();

  return (
    <>
      <div className="flex flex-col gap-2 pt-1.5">
        <label htmlFor={id} className="text-label">
          Implementer model
        </label>
        <ModelDropdown
          id={id}
          value={chosen}
          onChange={setChosen}
          // The one that failed would fail again.
          without={ticket.model}
          placeholder="Choose a model"
          className="w-full py-2 pl-3"
          itemClassName="px-3 py-2"
        />
      </div>
      <Button
        variant="filled"
        disabled={!chosen}
        onClick={() => chosen && tryWith(run.id, ticket.number, chosen)}
      >
        Use this model and try again
      </Button>
      <StopRunButton runId={run.id} />
    </>
  );
}
