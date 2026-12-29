import {
  type Recording,
  type Run,
  sessionAt,
  type Ticket,
} from "@fletcher/core";
import { useLayoutEffect, useRef } from "react";
import { useAppStore } from "../../store";
import { SessionEntries } from "./SessionEntries";
import { tokensFact } from "./TicketResult";
import { useReplay } from "./useReplay";

/** The Session tab of a ticket, with what it has used so far below. */
export function SessionView({ run, ticket }: { run: Run; ticket: Ticket }) {
  const name = ticket.work?.recording;
  const recording = useAppStore((state) =>
    name ? state.recordings.get(name) : undefined,
  );
  if (!ticket.work || !recording) return <NoSession />;
  const tokens = tokensFact(ticket.work.tokens);

  return (
    <>
      {ticket.status === "running" ? (
        <LiveSession
          key={ticket.number}
          replayKey={`${run.id}/${ticket.number}`}
          recording={recording}
        />
      ) : (
        <Scroller>
          <SessionEntries entries={sessionAt(recording)} />
        </Scroller>
      )}
      <p className="flex justify-between gap-3 border-border-hairline border-t pt-4">
        <span className="text-text-muted">{tokens.label}</span>
        <span
          className={`font-mono text-mono ${
            tokens.missing ? "text-text-muted" : ""
          }`}
        >
          {tokens.value}
        </span>
      </p>
    </>
  );
}

export function NoSession() {
  return <p className="text-text-muted">No session to show yet.</p>;
}

/** A session still going on, shown as its recording arrives. */
function LiveSession({
  replayKey,
  recording,
}: {
  replayKey: string;
  recording: Recording;
}) {
  const elapsed = useReplay(replayKey, recording);
  return (
    <Scroller>
      <SessionEntries entries={sessionAt(recording, elapsed)} />
    </Scroller>
  );
}

/** How near the end still counts as being at it. */
const nearEnd = 24;

/** Scrolls the entries, staying at the end as long as the developer is there. */
function Scroller({ children }: { children: React.ReactNode }) {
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
      {children}
    </section>
  );
}
