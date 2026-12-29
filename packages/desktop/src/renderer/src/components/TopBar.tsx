import { type Run, waitingCount } from "@fletcher/core";
import { ExampleDataMark } from "./ExampleDataMark";
import { StatusMark } from "./StatusMark";

export function TopBar({ run }: { run: Run }) {
  const waiting = waitingCount(run);

  return (
    <header className="flex h-[52px] shrink-0 items-center gap-[12px] border-border-hairline border-b pr-[20px] pl-[24px]">
      <h1 className="truncate text-title">{run.title}</h1>
      <span className="truncate font-mono text-mono-small text-text-muted">
        {run.branch}
      </span>
      <ExampleDataMark />
      <span className="ml-auto font-mono text-mono-small text-text-muted">
        {run.elapsedMinutes}m
      </span>
      {waiting > 0 && (
        <span className="flex items-center gap-[8px] pl-[12px] text-label">
          <StatusMark status="waiting" />
          {waiting} waiting for you
        </span>
      )}
    </header>
  );
}
