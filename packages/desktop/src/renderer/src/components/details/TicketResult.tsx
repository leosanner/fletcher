import type { Run, Ticket, TicketWork, Tokens } from "@fletcher/core";
import { duration, modelName } from "../canvas/format";

/** A failed ticket is retried once. */
const attempts = 2;

type Fact = {
  label: string;
  value: string | number;
  /** The provider did not send it, or not all of it. */
  missing?: boolean;
};

function tokensFact(tokens: Tokens): Fact {
  const label = "Tokens";
  if (tokens === "after-turn") return { label, value: "After this turn" };
  if (typeof tokens === "number") {
    return { label, value: tokens.toLocaleString("en-US") };
  }
  return { label, value: "Not reported", missing: true };
}

function subagentsFact({ count, notReported }: Subagents): Fact {
  return {
    label: "Subagents",
    value: notReported ? `${count}, no details` : count,
    missing: notReported !== undefined,
  };
}

type Subagents = NonNullable<TicketWork["subagents"]>;

function factsOf(run: Run, { number, model, seconds, work }: Ticket): Fact[] {
  const notStarted = "Not started";
  return [
    { label: "Model", value: modelName(model) },
    {
      label: "Attempt",
      value: work ? `${work.attempt} of ${attempts}` : notStarted,
    },
    {
      label: "Time",
      value: seconds === undefined ? notStarted : duration(seconds),
    },
    { label: "Branch", value: work ? `${run.branch}-${number}` : notStarted },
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
        {factsOf(run, ticket).map(({ label, value, missing }) => (
          <li key={label} className="flex items-center justify-between gap-3">
            <span className="text-text-muted">{label}</span>
            <span
              className={`text-right font-mono text-mono break-all ${
                missing ? "text-text-muted" : ""
              }`}
            >
              {value}
            </span>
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
