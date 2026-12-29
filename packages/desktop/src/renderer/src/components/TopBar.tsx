import { type Run, waitingCount } from "@fletcher/core";
import { ExampleDataMark } from "./ExampleDataMark";
import { StatusMark } from "./StatusMark";

export function TopBar({ run }: { run: Run }) {
  const waiting = waitingCount(run);

  return (
    <header className="flex h-13 shrink-0 items-center gap-3 border-border-hairline border-b pr-5 pl-6">
      <h1 className="truncate text-title">{run.title}</h1>
      <span className="truncate font-mono text-mono-small text-text-muted">
        {run.branch}
      </span>
      <ExampleDataMark />
      <span className="ml-auto font-mono text-mono-small text-text-muted">
        {run.elapsedMinutes}m
      </span>
      {waiting > 0 && (
        <span className="flex items-center gap-2 pl-3 text-label">
          <StatusMark status="waiting" />
          {waiting} waiting for you
        </span>
      )}
    </header>
  );
}
