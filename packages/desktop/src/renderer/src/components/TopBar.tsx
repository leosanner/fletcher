import type { Run } from "@fletcher/core";
import { ExampleDataMark } from "./ExampleDataMark";
import { WaitingCounter } from "./WaitingCounter";

export function TopBar({ run }: { run: Run }) {
  return (
    <header className="flex h-13 shrink-0 items-center gap-3 border-border-hairline border-b pr-5 pl-6">
      <h1 className="truncate text-title">{run.title}</h1>
      <span className="truncate font-mono text-mono-small text-text-muted">
        {run.branch}
      </span>
      <ExampleDataMark />
      {run.stopped && (
        <span className="font-mono text-mono-small">Run stopped</span>
      )}
      <span className="ml-auto font-mono text-mono-small text-text-muted">
        {Math.floor(run.elapsedSeconds / 60)}m
      </span>
      <WaitingCounter run={run} />
    </header>
  );
}
