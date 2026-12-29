import {
  exampleModels,
  type Model,
  type Plan,
  type Run,
  startsFirst,
  ticketRows,
} from "@fletcher/core";
import { useId, useState } from "react";
import { useAppStore } from "../../store";
import { Button } from "../Button";
import { modelName } from "../canvas/format";
import { Dropdown } from "../Dropdown";
import { ApprovalTitle } from "./ApprovalTitle";
import { FactList } from "./facts";
import { nothingOnGitHub } from "./github";

const atOnceChoices = [1, 2, 3, 4, 5];
const atOnceName = (atOnce: number) => `${atOnce} at most`;

const list = (numbers: number[]) => {
  const names = numbers.map((number) => `#${number}`);
  const last = names.pop();
  return names.length > 0 ? `${names.join(", ")} and ${last}` : last;
};

/** What approving the map would start, in sentences. */
function startOf(run: Run, plan: Plan) {
  const first = startsFirst(run);
  const goes = `${list(first)} ${first.length === 1 ? "goes" : "go"} first.`;
  if (first.length === run.tickets.length) return goes;
  // As many as ever stand side by side after the first ones.
  const widest = Math.max(
    ...ticketRows(run.tickets)
      .slice(1)
      .map((row) => row.length),
  );
  const together = Math.min(plan.atOnce, widest);
  return together > 1
    ? `${goes} Then up to ${together} tickets run at the same time.`
    : `${goes} Then one ticket runs at a time.`;
}

/** The approval of the ticket map, or what was chosen when it was approved. */
export function TicketMapResult({ run, plan }: { run: Run; plan: Plan }) {
  const waiting =
    run.steps.find((step) => step.name === "Tickets")?.status === "waiting";
  const approve = useAppStore((state) => state.approveTicketMap);

  if (!waiting) {
    return (
      <FactList
        label="Models for this run"
        facts={[
          {
            label: "Orchestrator",
            value: modelName(run.orchestrator.model),
          },
          { label: "Implementer", value: modelName(plan.implementer) },
          { label: "Running at once", value: atOnceName(plan.atOnce) },
        ]}
      />
    );
  }

  return (
    <>
      <section className="flex flex-col gap-3">
        <ApprovalTitle>Start with this map?</ApprovalTitle>
        <p className="text-text-muted">{startOf(run, plan)}</p>
        <Button variant="filled" onClick={() => approve(run.id)}>
          Approve and start
        </Button>
      </section>
      <Models run={run} plan={plan} />
      <ChangeOrder />
    </>
  );
}

function Models({ run, plan }: { run: Run; plan: Plan }) {
  const choose = useAppStore((state) => state.planImplementation);
  const modelOptions = exampleModels.map((model) => ({
    value: modelName(model),
    label: modelName(model),
  }));
  const named = (name: string) =>
    exampleModels.find((model) => modelName(model) === name) as Model;

  return (
    <section className="flex flex-col gap-3 border-border-hairline border-t pt-5">
      <h3 className="text-label">Models for this run</h3>
      <Choice
        label="Orchestrator"
        value={modelName(run.orchestrator.model)}
        options={modelOptions}
        onChange={(name) => choose(run.id, { orchestrator: named(name) })}
      />
      <Choice
        label="Implementer"
        value={modelName(plan.implementer)}
        options={modelOptions}
        onChange={(name) => choose(run.id, { implementer: named(name) })}
      />
      <Choice
        label="Running at once"
        value={String(plan.atOnce)}
        options={atOnceChoices.map((atOnce) => ({
          value: String(atOnce),
          label: atOnceName(atOnce),
        }))}
        onChange={(atOnce) => choose(run.id, { atOnce: Number(atOnce) })}
      />
    </section>
  );
}

function Choice({
  label,
  ...dropdown
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  const id = useId();

  return (
    <div className="flex items-center justify-between gap-3">
      <label htmlFor={id} className="text-text-muted">
        {label}
      </label>
      <Dropdown
        {...dropdown}
        id={id}
        className="w-42.5 py-1.75 pl-2.5 font-mono text-mono-small"
        itemClassName="px-2.5 py-1.75 font-mono text-mono-small"
      />
    </div>
  );
}

function ChangeOrder() {
  const [notice, setNotice] = useState("");

  return (
    <section className="flex flex-col gap-2 border-border-hairline border-t pt-5">
      <h3 className="text-label">Change the order</h3>
      <p className="text-text-muted">
        Edit which tickets block each other on GitHub, then reload.
      </p>
      <div className="flex gap-2">
        <Button
          variant="outlined"
          className="flex-1"
          onClick={() => setNotice(nothingOnGitHub)}
        >
          Open on GitHub
        </Button>
        {/* The invented map has nowhere to have changed. */}
        <Button
          variant="outlined"
          className="flex-1"
          onClick={() => setNotice("Reloaded: the order is the same.")}
        >
          Reload map
        </Button>
      </div>
      <p role="status" className="text-text-muted empty:hidden">
        {notice}
      </p>
    </section>
  );
}
