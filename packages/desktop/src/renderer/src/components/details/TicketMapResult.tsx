import {
  type BuildSettings,
  mostAtOnce,
  type Run,
  readyTickets,
  stepStatus,
} from "@fletcher/core";
import { type ReactNode, useId } from "react";
import { useAppStore } from "../../store";
import { Button } from "../Button";
import { modelName } from "../canvas/format";
import { Dropdown } from "../Dropdown";
import { ModelDropdown } from "../ModelDropdown";
import { FactList } from "./facts";
import { OpenOnGitHub } from "./OpenOnGitHub";
import { listNumbers } from "./tickets";
import { WaitingTitle } from "./WaitingTitle";

const atOnceChoices = [1, 2, 3, 4, 5];
const atOnceName = (atOnce: number) => `${atOnce} at most`;

/** What approving the map would start, in sentences. */
function startOf(run: Run, settings: BuildSettings) {
  const first = readyTickets(run);
  const goes = `${listNumbers(first)} ${first.length === 1 ? "goes" : "go"} first.`;
  if (first.length === run.tickets.length) return goes;
  const later = run.tickets.filter((ticket) => !first.includes(ticket.number));
  const together = Math.min(settings.atOnce, mostAtOnce(later));
  return together > 1
    ? `${goes} Then up to ${together} tickets run at the same time.`
    : `${goes} Then one ticket runs at a time.`;
}

/** The approval of the ticket map, or what was chosen when it was approved. */
export function TicketMapResult({
  run,
  settings,
}: {
  run: Run;
  settings: BuildSettings;
}) {
  const waiting = stepStatus(run, "Tickets") === "waiting";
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
          { label: "Implementer", value: modelName(settings.implementer) },
          { label: "Running at once", value: atOnceName(settings.atOnce) },
        ]}
      />
    );
  }

  return (
    <>
      <section className="flex flex-col gap-3">
        <WaitingTitle>Start with this map?</WaitingTitle>
        <p className="text-text-muted">{startOf(run, settings)}</p>
        <Button variant="filled" onClick={() => approve(run.id)}>
          Approve and start
        </Button>
      </section>
      <Models run={run} settings={settings} />
      <ChangeOrder />
    </>
  );
}

const roleDropdown = {
  className: "w-42.5 py-1.75 pl-2.5 font-mono text-mono-small",
  itemClassName: "px-2.5 py-1.75 font-mono text-mono-small",
};

function Models({ run, settings }: { run: Run; settings: BuildSettings }) {
  const choose = useAppStore((state) => state.chooseBuildSettings);

  return (
    <section className="flex flex-col gap-3 border-border-hairline border-t pt-5">
      <h3 className="text-label">Models for this run</h3>
      <Choice label="Orchestrator">
        {(id) => (
          <ModelDropdown
            {...roleDropdown}
            id={id}
            value={run.orchestrator.model}
            onChange={(orchestrator) => choose(run.id, { orchestrator })}
          />
        )}
      </Choice>
      <Choice label="Implementer">
        {(id) => (
          <ModelDropdown
            {...roleDropdown}
            id={id}
            value={settings.implementer}
            onChange={(implementer) => choose(run.id, { implementer })}
          />
        )}
      </Choice>
      <Choice label="Running at once">
        {(id) => (
          <Dropdown
            {...roleDropdown}
            id={id}
            value={String(settings.atOnce)}
            options={atOnceChoices.map((atOnce) => ({
              value: String(atOnce),
              label: atOnceName(atOnce),
            }))}
            onChange={(atOnce) => choose(run.id, { atOnce: Number(atOnce) })}
          />
        )}
      </Choice>
    </section>
  );
}

/** A row with its label, and what is chosen beside it. */
function Choice({
  label,
  children,
}: {
  label: string;
  children: (id: string) => ReactNode;
}) {
  const id = useId();

  return (
    <div className="flex items-center justify-between gap-3">
      <label htmlFor={id} className="text-text-muted">
        {label}
      </label>
      {children(id)}
    </div>
  );
}

function ChangeOrder() {
  return (
    <section className="flex flex-col gap-2 border-border-hairline border-t pt-5">
      <h3 className="text-label">Change the order</h3>
      <p className="text-text-muted">
        Edit which tickets block each other on GitHub, then reload.
      </p>
      <OpenOnGitHub
        variant="outlined"
        className="flex-1"
        // The invented map has nowhere to have changed.
        beside={(say) => (
          <Button
            variant="outlined"
            className="flex-1"
            onClick={() => say("Reloaded: the order is the same.")}
          >
            Reload map
          </Button>
        )}
      />
    </section>
  );
}
