import { type Prd, type Run, stepStatus } from "@fletcher/core";
import { modelName } from "../canvas/format";
import { ApprovalDecision } from "./ApprovalDecision";
import { ApprovalLayout } from "./ApprovalLayout";
import { type Fact, FactList } from "./facts";
import { OpenOnGitHub } from "./OpenOnGitHub";

/** The PRD in full, and beside it its approval while it waits. */
export function PrdResult({ run, prd }: { run: Run; prd: Prd }) {
  const waiting = stepStatus(run, "PRD") === "waiting";
  const facts: Fact[] = [
    { label: "Issue", value: `#${prd.spec}` },
    { label: "Milestone", value: run.title },
    { label: "Written by", value: modelName(prd.model) },
  ];

  return (
    <ApprovalLayout
      aside={
        <>
          {waiting && (
            <ApprovalDecision
              runId={run.id}
              step="PRD"
              question="Approve the PRD?"
              next={`Next, ${prd.model.provider} splits it into tickets.`}
            />
          )}
          <div className="border-border-hairline border-t pt-4.5">
            <FactList label="About the PRD" facts={facts} />
          </div>
          <OpenOnGitHub variant="text" className="w-fit" />
        </>
      }
    >
      <div className="flex flex-col gap-5.5">
        {prd.sections.map(({ title, text }) => (
          <section key={title} className="flex flex-col gap-1.5">
            <h3 className="text-title">{title}</h3>
            {typeof text === "string" ? (
              <p>{text}</p>
            ) : (
              <ol className="list-inside list-decimal">
                {text.map((item, index) => (
                  // Two may read the same, and none ever moves.
                  // biome-ignore lint/suspicious/noArrayIndexKey: see above.
                  <li key={index}>{item}</li>
                ))}
              </ol>
            )}
          </section>
        ))}
      </div>
    </ApprovalLayout>
  );
}
