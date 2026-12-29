import {
  maxAttempts,
  type Run,
  type Ticket,
  type TicketWork,
  ticketBranch,
} from "@fletcher/core";
import { useAppStore } from "../../store";
import { Button } from "../Button";
import { duration, modelName } from "../canvas/format";
import { ApprovalTitle } from "./ApprovalTitle";
import { type Fact, FactList, tokensFact } from "./facts";
import { permissionSentence } from "./permission";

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
  const waits = ticket.permission !== undefined && !ticket.permission.chosen;

  return (
    <>
      {waits && <PermissionAsked run={run} ticket={ticket} />}
      <div
        className={waits ? "border-border-hairline border-t pt-5" : undefined}
      >
        <FactList label="Facts" facts={factsOf(run, ticket)} />
      </div>
      {why && <Note title="Why some values are missing">{why}</Note>}
      <Note title="What to build">{ticket.whatToBuild}</Note>
    </>
  );
}

/** The request a ticket waits on, to be allowed or denied. */
function PermissionAsked({ run, ticket }: { run: Run; ticket: Ticket }) {
  const answer = useAppStore((state) => state.answerPermission);
  const { permission, model, number } = ticket;
  if (!permission) return null;

  return (
    <section aria-label="Permission request" className="flex flex-col gap-3">
      <ApprovalTitle>Permission request</ApprovalTitle>
      <p>{permissionSentence(model, permission)}</p>
      <p className="break-all font-mono text-mono text-text-muted">
        {permission.where}
      </p>
      <div className="flex gap-2">
        <Button
          variant="filled"
          className="flex-1"
          onClick={() => answer(run.id, number, "allowed")}
        >
          Allow
        </Button>
        <Button
          variant="outlined"
          className="flex-1"
          onClick={() => answer(run.id, number, "denied")}
        >
          Deny
        </Button>
      </div>
    </section>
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
