import { closedIssues, type PullRequest, type Run } from "@fletcher/core";
import { StatusMark } from "../StatusMark";
import { FactList } from "./facts";
import { OpenOnGitHub } from "./OpenOnGitHub";
import { numberRanges } from "./tickets";

/** The pull request: its checks and what it merges. Merging is GitHub's. */
export function PrResult({ run, pr }: { run: Run; pr: PullRequest }) {
  const skipped = run.tickets.filter((ticket) => ticket.status === "skipped");

  return (
    <>
      <section className="flex flex-col gap-2.5">
        <h3 className="text-label">Checks</h3>
        <ul aria-label="Checks" className="flex flex-col gap-2.5">
          {pr.checks.map((check) => (
            <li key={check.name} className="flex items-center gap-2">
              <span className="mr-auto text-text-muted">{check.name}</span>
              <span className="font-mono text-mono">
                {check.passed ? "Passed" : "Running"}
              </span>
              <StatusMark status={check.passed ? "done" : "running"} />
            </li>
          ))}
        </ul>
      </section>
      <div className="border-border-hairline border-t pt-5">
        <FactList
          label="Facts"
          facts={[
            { label: "Branch", value: run.branch },
            { label: "Into", value: pr.into },
            { label: "Commits", value: pr.commits },
            {
              label: "Closes",
              value: numberRanges(closedIssues(run, pr.spec)) || "Nothing",
            },
          ]}
        />
      </div>
      {skipped.length > 0 && (
        <section className="flex flex-col gap-1.5 border-border-hairline border-t pt-5">
          <h3 className="text-label">Skipped</h3>
          <ul aria-label="Skipped tickets" className="flex flex-col gap-1">
            {skipped.map((ticket) => (
              <li key={ticket.number}>
                #{ticket.number} {ticket.title}
              </li>
            ))}
          </ul>
          <p className="text-text-muted">
            Not implemented, so merging leaves them and the spec open.
          </p>
        </section>
      )}
      <div className="flex flex-col gap-3 border-border-hairline border-t pt-5">
        <p className="text-text-muted">
          You review and merge it on GitHub. The run ends when it is merged.
        </p>
        <OpenOnGitHub variant="filled" />
      </div>
    </>
  );
}
