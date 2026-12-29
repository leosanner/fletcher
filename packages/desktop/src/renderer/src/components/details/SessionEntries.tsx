import type { ActionState, SessionEntry } from "@fletcher/core";
import type { ReactNode } from "react";
import { StatusMark } from "../StatusMark";

/** What a session said and did, each kind of thing looking its own way. */
export function SessionEntries({ entries }: { entries: SessionEntry[] }) {
  return (
    <ol aria-label="Session entries" className="flex flex-col gap-4">
      {entries.map((entry) => (
        <li key={entry.id} data-kind={entry.kind}>
          <Entry entry={entry} />
        </li>
      ))}
    </ol>
  );
}

const commandWords: Record<ActionState, string> = {
  running: "Running",
  done: "Ran",
  failed: "Ran, and it failed",
  stopped: "Stopped",
};

const editWords = { add: "Added", update: "Edited", delete: "Deleted" };

function editWord(entry: Extract<SessionEntry, { kind: "edit" }>) {
  const done = entry.change ? editWords[entry.change] : "Wrote";
  if (entry.state === "done") return done;
  // What was being done to the file, when it did not happen.
  const change = entry.change ?? "write";
  if (entry.state === "running") return `Trying to ${change}`;
  return entry.state === "failed"
    ? `Could not ${change}`
    : `Stopped before it could ${change}`;
}

function Entry({ entry }: { entry: SessionEntry }) {
  switch (entry.kind) {
    case "message":
      return <p className="whitespace-pre-wrap break-words">{entry.text}</p>;
    case "command":
      return (
        <Action
          word={commandWords[entry.state]}
          running={entry.state === "running"}
          subject={entry.command}
          output={entry.output}
        />
      );
    case "edit":
      return (
        <Action
          word={editWord(entry)}
          running={entry.state === "running"}
          subject={entry.path}
          output={entry.output}
        />
      );
    case "subagent":
      return (
        <Action
          word="Subagent"
          subject={entry.task ?? "Codex does not say what it was asked to do."}
        />
      );
    case "error":
      return (
        <div className="flex flex-col gap-3">
          <p className="flex items-center gap-2 text-label">
            <StatusMark status="waiting" />
            The session ended with an error
          </p>
          <Output>{entry.message}</Output>
        </div>
      );
  }
}

/** Something the agent did: the word for it, what to, and what came out. */
function Action({
  word,
  running = false,
  subject,
  output,
}: {
  word: string;
  running?: boolean;
  subject: string;
  output?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5 border-border-hairline border-l pl-3">
      <p
        className={`flex items-center gap-2 text-label ${
          running ? "" : "text-text-muted"
        }`}
      >
        {word}
        {running && <StatusMark status="running" />}
      </p>
      <p className="whitespace-pre-wrap break-all font-mono text-mono text-text-muted">
        {subject}
      </p>
      {output && <Output>{output}</Output>}
    </div>
  );
}

function Output({ children }: { children: ReactNode }) {
  return (
    <pre className="whitespace-pre-wrap break-all bg-bg-raised px-2.5 py-2 font-mono text-mono-small">
      {children}
    </pre>
  );
}
