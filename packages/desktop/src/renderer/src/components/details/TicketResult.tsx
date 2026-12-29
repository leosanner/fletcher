import {
  isAsking,
  maxAttempts,
  type Run,
  type Ticket,
  type TicketWork,
  ticketBranch,
} from "@fletcher/core";
import { useAppStore } from "../../store";
import { Button } from "../Button";
import { duration, modelName } from "../canvas/format";
import { Decision } from "./Decision";
import { type Fact, FactList, tokensFact } from "./facts";
import { permissionSentence } from "./permission";
import { WaitingTitle } from "./WaitingTitle";

function subagentsFact({ count, notReported }: Subagents): Fact {
  return {
    label: "Subagents",
    value: notReported ? `${count}, no details` : count,
    missing: notReported !== undefined,
  };
}

type Subagents = NonNullable<TicketWork["subagents"]>;

/** Past the automatic retry, there is no number to be out of. */
const attemptOf = (attempt: number) =>
  attempt > maxAttempts ? attempt : `${attempt} of ${maxAttempts}`;

const notStarted = "Not started";

/** What there is of the work itself, which a decision goes by. */
function workFacts(run: Run, ticket: Ticket): Fact[] {
  const { work } = ticket;
  return [
    { label: "Branch", value: work ? ticketBranch(run, ticket) : notStarted },
    { label: "Commits", value: work ? work.commits : notStarted },
    work ? tokensFact(work.tokens) : { label: "Tokens", value: notStarted },
  ];
}

function factsOf(run: Run, ticket: Ticket): Fact[] {
  const { model, work } = ticket;
  return [
    { label: "Model", value: modelName(model) },
    {
      label: "Attempt",
      value: work ? attemptOf(work.attempt) : notStarted,
    },
    {
      label: "Time",
      value: work ? duration(work.seconds) : notStarted,
    },
    ...workFacts(run, ticket),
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
  const waits = isAsking(ticket);
  const { problem, work } = ticket;
  const deciding =
    !run.stopped && problem !== undefined && problem.kind !== "session-error";
  const rejections = work?.rejections ?? [];

  return (
    <>
      {waits && <PermissionAsked run={run} ticket={ticket} />}
      {deciding && <Decision run={run} ticket={ticket} />}
      {rejections.length > 0 && <Rejections reasons={rejections} />}
      <div
        className={
          waits || deciding || rejections.length > 0
            ? "border-border-hairline border-t pt-5"
            : undefined
        }
      >
        <FactList
          label="Facts"
          facts={(deciding ? workFacts : factsOf)(run, ticket)}
        />
      </div>
      {why && <Note title="Why some values are missing">{why}</Note>}
      {ticket.status === "skipped" && (
        <Note title="Skipped">
          It is not implemented in this run. It stays open on GitHub.
        </Note>
      )}
      {work?.note && <Note title="Your note">{work.note}</Note>}
      {!deciding && <Note title="What to build">{ticket.whatToBuild}</Note>}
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
      <WaitingTitle>Permission request</WaitingTitle>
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

/** Why the orchestrator rejected each attempt, the latest first. */
function Rejections({ reasons }: { reasons: string[] }) {
  return (
    <section
      aria-label="Rejections"
      className="flex flex-col gap-4 border-border-hairline border-t pt-5"
    >
      <h3 className="text-label">Why the orchestrator rejected it</h3>
      {reasons
        .map((reason, index) => (
          // Two may read the same, and none ever moves.
          // biome-ignore lint/suspicious/noArrayIndexKey: see above.
          <div key={index} className="flex flex-col gap-1">
            <h4 className="font-mono text-mono-small text-text-muted">
              Attempt {index + 1}
            </h4>
            <p>{reason}</p>
          </div>
        ))
        .reverse()}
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
