import type { Run, Step } from "@fletcher/core";
import * as Tabs from "@radix-ui/react-tabs";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { type Selection, selectionId, useAppStore } from "../../store";
import { Button } from "../Button";
import { modelName } from "../canvas/format";
import { DocsResult } from "./Docs";
import { PrdResult } from "./Prd";
import { PrResult } from "./PrResult";
import { Questions } from "./Questions";
import { NoSession, SessionView } from "./SessionView";
import { TicketMapResult } from "./TicketMapResult";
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
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      // Something on top of the panel may have taken it already.
      if (event.key === "Escape" && !event.defaultPrevented) onClose();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  return (
    <aside
      aria-label="Details"
      className={`flex min-h-0 min-w-0 flex-col border-border-hairline border-l pb-6 ${
        expanded ? "flex-1 px-9 pt-7" : "w-90 shrink-0 px-6 pt-5"
      }`}
    >
      {/* Each selection starts on its result. */}
      <Details
        key={selectionId(selection)}
        run={run}
        selection={selection}
        onClose={onClose}
      />
    </aside>
  );
}

function Details({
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
  const { above, title, model, result, session, firstTab } = describe(
    run,
    selection,
  );
  const [tab, setTab] = useState(firstTab);
  const heading = useRef<HTMLHeadingElement>(null);
  const showResult = useAppStore((state) => state.showResult);
  const resultShown = useAppStore((state) => state.resultShown);
  useEffect(() => {
    if (!showResult) return;
    // What an action leads to is on the result.
    setTab(firstTab);
    heading.current?.focus();
    resultShown();
  }, [showResult, resultShown, firstTab]);

  return (
    <Tabs.Root
      value={tab}
      onValueChange={setTab}
      // The result scrolls with all above it; a session scrolls on its own.
      className={`flex min-h-0 flex-1 flex-col gap-5.5 ${
        tab === "result" ? "overflow-y-auto" : ""
      }`}
    >
      <header className="flex flex-col gap-1">
        <div className="flex gap-5 font-mono text-mono-small text-text-muted">
          <span className="mr-auto flex gap-5">
            <span>{above}</span>
            {/* A session says whose it is. */}
            {(tab === "session" || model?.onResult) && model && (
              <span>{model.name}</span>
            )}
          </span>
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
        <h2 ref={heading} tabIndex={-1} className="w-fit text-heading">
          {title}
        </h2>
      </header>
      <Tabs.List className="flex shrink-0 gap-5 border-border-hairline border-b">
        <Tab value="result">Result</Tab>
        <Tab value="session">Session</Tab>
      </Tabs.List>
      <Tabs.Content value="result" className="flex flex-col gap-5.5">
        {result}
      </Tabs.Content>
      <Tabs.Content
        value="session"
        // What scrolls inside it takes the focus, not the panel around it.
        tabIndex={-1}
        className="flex min-h-0 flex-1 flex-col gap-4 data-[state=inactive]:hidden"
      >
        {session}
      </Tabs.Content>
    </Tabs.Root>
  );
}

const nothingYet = <p className="text-text-muted">Nothing here yet.</p>;

/** What the panel says about the selected step or ticket. */
function describe(run: Run, selection: Selection) {
  if (selection.kind === "step") return describeStep(run, selection.name);
  const ticket = run.tickets.find((one) => one.number === selection.number);
  // What went wrong with a session is on its tab.
  const error = ticket?.problem?.kind === "session-error";
  return {
    firstTab: error ? "session" : "result",
    above: `#${selection.number}`,
    title: ticket?.title,
    model: ticket && {
      // A model that was not found is not named.
      name: error ? ticket.model.provider : modelName(ticket.model),
      // A decision is about the model too.
      onResult: ticket.problem !== undefined,
    },
    result: ticket ? <TicketResult run={run} ticket={ticket} /> : nothingYet,
    session: ticket ? <SessionView run={run} ticket={ticket} /> : <NoSession />,
  };
}

/**
 * What there is to show of each step, beside its name. Nothing for one that has
 * made nothing yet.
 */
const stepViews: Record<
  Step["name"],
  (run: Run) => { above: string; title?: string; result: ReactNode } | undefined
> = {
  // The questions go by who asks them.
  Questions: ({ id, questions }) =>
    questions && {
      above: modelName(questions.model),
      result: <Questions runId={id} questions={questions} />,
    },
  PRD: (run) =>
    run.prd && {
      above: `Spec #${run.prd.spec}`,
      title: run.title,
      result: <PrdResult run={run} prd={run.prd} />,
    },
  Tickets: (run) =>
    run.buildSettings && {
      above: `Milestone ${run.title}`,
      title: "Ticket map",
      result: <TicketMapResult run={run} settings={run.buildSettings} />,
    },
  Implementation: () => undefined,
  Document: (run) =>
    run.docs && {
      above: `docs/features/${run.branch.replace(/^feat\//, "")}`,
      result: <DocsResult run={run} docs={run.docs} />,
    },
  PR: (run) =>
    run.pr && {
      above: `#${run.pr.number}`,
      title: run.pr.title,
      result: <PrResult run={run} pr={run.pr} />,
    },
};

function describeStep(run: Run, name: Step["name"]) {
  return {
    firstTab: "result",
    above: "Step",
    title: name as string,
    model: undefined,
    result: nothingYet,
    session: <NoSession />,
    ...stepViews[name](run),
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
