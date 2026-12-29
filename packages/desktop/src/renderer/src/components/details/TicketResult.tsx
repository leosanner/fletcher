import {
  maxAttempts,
  type Run,
  type Ticket,
  type TicketWork,
  ticketBranch,
} from "@fletcher/core";
import { duration, modelName } from "../canvas/format";
import { type Fact, FactValue, tokensFact } from "./facts";

function subagentsFact({ count, notReported }: Subagents): Fact {
  return {
    label: "Subagents",
    value: notReported ? `${count}, no details` : count,
    missing: notReported !== undefined,
  };
}

type Subagents = NonNullable<TicketWork["subagents"]>;

function factsOf(run: Run, ticket: Ticket): Fact[] {
  const { model, work } = ticket;
  const notStarted = "Not started";
  return [
    { label: "Model", value: modelName(model) },
    {
      label: "Attempt",
      value: work ? `${work.attempt} of ${maxAttempts}` : notStarted,
    },
    {
      label: "Time",
      value: work ? duration(work.seconds) : notStarted,
    },
    { label: "Branch", value: work ? ticketBranch(run, ticket) : notStarted },
    { label: "Commits", value: work ? work.commits : notStarted },
    work ? tokensFact(work.tokens) : { label: "Tokens", value: notStarted },
    ...(work?.subagents ? [subagentsFact(work.subagents)] : []),
    { label: "Verdict", value: work?.verdict ?? "Not judged yet" },
  ];
}

/** Why the provider left values out, in sentences. */
function reasons(work: TicketWork | undefined) {
  if (!work) return "";
  const { tokens, subagents } = work;
  return [
    typeof tokens === "object" ? tokens.notReported : undefined,
    subagents?.notReported,
  ]
    .filter(Boolean)
    .join(" ");
}

export function TicketResult({ run, ticket }: { run: Run; ticket: Ticket }) {
  const why = reasons(ticket.work);

  return (
    <>
      <ul aria-label="Facts" className="flex flex-col gap-2.5">
        {factsOf(run, ticket).map((fact) => (
          <li
            key={fact.label}
            className="flex items-center justify-between gap-3"
          >
            <span className="text-text-muted">{fact.label}</span>
            <FactValue fact={fact} />
          </li>
        ))}
      </ul>
      {why && <Note title="Why some values are missing">{why}</Note>}
      <Note title="What to build">{ticket.whatToBuild}</Note>
    </>
  );
}

function Note({ title, children }: { title: string; children: string }) {
  return (
    <section className="flex flex-col gap-1.5 border-border-hairline border-t pt-5">
      <h3 className="text-label">{title}</h3>
      <p className="text-text-muted">{children}</p>
    </section>
  );
}
