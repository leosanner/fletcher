import type { Run } from "@fletcher/core";
import * as Tabs from "@radix-ui/react-tabs";
import { useEffect } from "react";
import { type Selection, selectionId, useAppStore } from "../../store";
import { Button } from "../Button";
import { TicketResult } from "./TicketResult";

/** Details of the selected step or ticket: what came of it, and its session. */
export function DetailsPanel({
  run,
  selection,
  onClose,
}: {
  run: Run;
  selection: Selection;
  onClose: () => void;
}) {
  const expanded = useAppStore((state) => state.detailsExpanded);
  const toggleExpanded = useAppStore((state) => state.toggleDetailsExpanded);
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      // Something on top of the panel may have taken it already.
      if (event.key === "Escape" && !event.defaultPrevented) onClose();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  const { above, title, result } = describe(run, selection);

  return (
    <aside
      aria-label="Details"
      className={`flex min-w-0 flex-col gap-5.5 overflow-y-auto border-border-hairline border-l pb-6 ${
        expanded ? "flex-1 px-9 pt-7" : "w-90 shrink-0 px-6 pt-5"
      }`}
    >
      <header className="flex flex-col gap-1">
        <div className="flex gap-5 font-mono text-mono-small text-text-muted">
          <span className="mr-auto">{above}</span>
          <Button
            variant="text"
            className="font-mono text-mono-small"
            onClick={toggleExpanded}
          >
            {expanded ? "Collapse" : "Expand"}
          </Button>
          <Button
            variant="text"
            className="font-mono text-mono-small"
            onClick={onClose}
          >
            Close
          </Button>
        </div>
        <h2 className="text-heading">{title}</h2>
      </header>
      {/* Each selection starts on its result. */}
      <Tabs.Root
        key={selectionId(selection)}
        defaultValue="result"
        className="flex flex-col gap-5.5"
      >
        <Tabs.List className="flex gap-5 border-border-hairline border-b">
          <Tab value="result">Result</Tab>
          <Tab value="session">Session</Tab>
        </Tabs.List>
        <Tabs.Content value="result" className="flex flex-col gap-5.5">
          {result}
        </Tabs.Content>
        <Tabs.Content value="session">
          <p className="text-text-muted">No session to show yet.</p>
        </Tabs.Content>
      </Tabs.Root>
    </aside>
  );
}

const nothingYet = <p className="text-text-muted">Nothing here yet.</p>;

/** What the panel says about the selected step or ticket. */
function describe(run: Run, selection: Selection) {
  if (selection.kind === "step") {
    const step = run.steps.find((one) => one.name === selection.name);
    return {
      // The PRD goes by its spec, as the design draws it.
      above: selection.name === "PRD" ? step?.summary : "Step",
      title: selection.name,
      result: nothingYet,
    };
  }
  const ticket = run.tickets.find((one) => one.number === selection.number);
  return {
    above: `#${selection.number}`,
    title: ticket?.title,
    result: ticket ? <TicketResult run={run} ticket={ticket} /> : nothingYet,
  };
}

function Tab({ value, children }: { value: string; children: string }) {
  return (
    <Tabs.Trigger
      value={value}
      className="border-transparent border-b pb-2.25 text-label text-text-muted data-[state=active]:border-border-strong data-[state=active]:text-text-primary"
    >
      {children}
    </Tabs.Trigger>
  );
}
