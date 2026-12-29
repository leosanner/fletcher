import {
  isAsking,
  type PermissionRequest,
  type Recording,
  type Run,
  sessionAt,
  type Ticket,
} from "@fletcher/core";
import { type ReactNode, useLayoutEffect, useRef } from "react";
import { useAppStore } from "../../store";
import { StatusMark } from "../StatusMark";
import { FactValue, tokensFact } from "./facts";
import { permissionSentence } from "./permission";
import { SessionEntries } from "./SessionEntries";
import { useReplay } from "./useReplay";

/** The Session tab of a ticket, with what it has used so far below. */
export function SessionView({ run, ticket }: { run: Run; ticket: Ticket }) {
  const name = ticket.work?.recording;
  const recording = useAppStore((state) =>
    name ? state.recordings.get(name) : undefined,
  );
  if (!ticket.work || !recording) return <NoSession />;
  const { permission, model } = ticket;
  // Only a session still going on is replayed, asking or not. The recording
  // holds no request of its own, so that one stays below what has arrived.
  const replayKey =
    ticket.status === "running" || isAsking(ticket)
      ? `${run.id}/${ticket.number}`
      : null;
  const tokens = tokensFact(ticket.work.tokens);

  return (
    <>
      <Session replayKey={replayKey} recording={recording}>
        {permission && (
          <PermissionEntry
            sentence={permissionSentence(model, permission)}
            permission={permission}
          />
        )}
      </Session>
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

const chosenWords = { allowed: "You allowed it", denied: "You denied it" };

/** A permission request, and what was chosen. */
function PermissionEntry({
  sentence,
  permission: { where, chosen },
}: {
  sentence: string;
  permission: PermissionRequest;
}) {
  return (
    <section
      aria-label="Permission request"
      className="mt-4 flex flex-col gap-1.5 border-border-hairline border-l pl-3"
    >
      <p className="flex items-center gap-2 text-label">
        {chosen ? chosenWords[chosen] : "Waiting for you"}
        {!chosen && <StatusMark status="waiting" />}
      </p>
      <p>{sentence}</p>
      <p className="break-all font-mono text-mono text-text-muted">{where}</p>
    </section>
  );
}

/** How near the end still counts as being at it. */
const nearEnd = 24;

/** The entries, scrolled to the end as long as the developer is there. */
function Session({
  replayKey,
  recording,
  children,
}: {
  replayKey: string | null;
  recording: Recording;
  /** What stays below the recording. */
  children: ReactNode;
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
      {children}
    </section>
  );
}
