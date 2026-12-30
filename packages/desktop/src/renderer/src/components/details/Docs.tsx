import { type Docs, type Run, stepStatus } from "@fletcher/core";
import { useState } from "react";
import { ApprovalDecision } from "./ApprovalDecision";
import { ApprovalLayout } from "./ApprovalLayout";
import { Markdown } from "./Markdown";

/** The docs, a file at a time, and beside them their approval while it waits. */
export function DocsResult({ run, docs }: { run: Run; docs: Docs }) {
  const [name, setName] = useState(docs.files[0]?.name);
  const open = docs.files.find((file) => file.name === name);
  const waiting = stepStatus(run, "Document") === "waiting";

  return (
    <ApprovalLayout
      aside={
        <>
          {waiting && (
            <ApprovalDecision
              runId={run.id}
              step="Document"
              question="Keep these docs?"
              next={`Next, ${run.orchestrator.model.provider} opens the pull request.`}
            />
          )}
          <ul
            aria-label="Files"
            className="flex flex-col gap-0.5 border-border-hairline border-t pt-4.5"
          >
            {docs.files.map((file) => (
              <li key={file.name}>
                <button
                  type="button"
                  aria-current={file.name === name}
                  onClick={() => setName(file.name)}
                  className={`flex w-full items-center justify-between gap-3 px-2.5 py-1.75 font-mono ${
                    file.name === name
                      ? "bg-bg-raised text-text-primary"
                      : "text-text-muted"
                  }`}
                >
                  <span className="truncate text-mono">{file.name}</span>
                  <span className="text-mono-small text-text-muted">
                    {file.change}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      }
    >
      {open && (
        <article aria-label={open.name} className="flex flex-col gap-4.5">
          <Markdown>{open.text}</Markdown>
        </article>
      )}
    </ApprovalLayout>
  );
}
