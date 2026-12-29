import {
  type Recording,
  type Run,
  sessionAt,
  type Ticket,
} from "@fletcher/core";
import { useLayoutEffect, useRef } from "react";
import { useAppStore } from "../../store";
import { FactValue, tokensFact } from "./facts";
import { SessionEntries } from "./SessionEntries";
import { useReplay } from "./useReplay";

/** The Session tab of a ticket, with what it has used so far below. */
export function SessionView({ run, ticket }: { run: Run; ticket: Ticket }) {
  const name = ticket.work?.recording;
  const recording = useAppStore((state) =>
    name ? state.recordings.get(name) : undefined,
  );
  if (!ticket.work || !recording) return <NoSession />;
  // Only a session still going on is replayed.
  const replayKey =
    ticket.status === "running" ? `${run.id}/${ticket.number}` : null;
  const tokens = tokensFact(ticket.work.tokens);

  return (
    <>
      <Session replayKey={replayKey} recording={recording} />
      <p className="flex justify-between gap-3 border-border-hairline border-t pt-4">
        <span className="text-text-muted">{tokens.label}</span>
        <FactValue fact={tokens} />
      </p>
    </>
  );
}

export function NoSession() {
  return <p className="text-text-muted">No session to show yet.</p>;
}

/** How near the end still counts as being at it. */
const nearEnd = 24;

/** The entries, scrolled to the end as long as the developer is there. */
function Session({
  replayKey,
  recording,
}: {
  replayKey: string | null;
  recording: Recording;
}) {
  const elapsed = useReplay(replayKey, recording);
  const box = useRef<HTMLElement>(null);
  const atEnd = useRef(true);
  useLayoutEffect(() => {
    const element = box.current;
    if (element && atEnd.current) element.scrollTop = element.scrollHeight;
  });

  return (
    <section
      ref={box}
      aria-label="Session"
      // biome-ignore lint/a11y/noNoninteractiveTabindex: it scrolls by keyboard.
      tabIndex={0}
      onScroll={({ currentTarget: at }) => {
        atEnd.current =
          at.scrollHeight - at.scrollTop - at.clientHeight < nearEnd;
      }}
      className="min-h-0 flex-1 overflow-y-auto focus-visible:-outline-offset-1"
    >
      <SessionEntries entries={sessionAt(recording, elapsed)} />
    </section>
  );
}
