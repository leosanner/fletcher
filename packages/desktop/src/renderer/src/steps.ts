// What the app knows about each step of a workflow, in one place. Every step has
// an entry, so that none is forgotten where it matters.
import {
  approveDocs,
  approvePrd,
  askForChanges,
  askForDocChanges,
  type Run,
  type Step,
} from "@fletcher/core";

/** What approving and sending back do, and what there is to see next. */
type Approval = {
  approve: (run: Run) => Run;
  sendBack: (run: Run, note: string) => Run;
  next: Step["name"];
  /** Whether the invented work goes on from the approval. */
  startsMoving: boolean;
};

type StepFacts = {
  /** It has much to read, so its details open expanded. */
  opensExpanded: boolean;
  /**
   * What the developer is asked to do when it waits for them. Absent for one
   * that never does.
   */
  waits?: string;
  /** For one whose work is approved, or sent back with a note. */
  approval?: Approval;
};

export const stepFacts = {
  Questions: { opensExpanded: true, waits: "Answer the questions" },
  PRD: {
    opensExpanded: true,
    waits: "Approve the PRD",
    approval: {
      approve: approvePrd,
      sendBack: askForChanges,
      next: "Tickets",
      startsMoving: false,
    },
  },
  Tickets: { opensExpanded: false, waits: "Approve the ticket map" },
  Implementation: { opensExpanded: false },
  Document: {
    opensExpanded: true,
    waits: "Approve the docs",
    approval: {
      approve: approveDocs,
      sendBack: askForDocChanges,
      next: "PR",
      // The pull request's checks go on from its approval.
      startsMoving: true,
    },
  },
  PR: { opensExpanded: false },
} satisfies Record<Step["name"], StepFacts>;

/** The steps whose work waits for an approval, or a note on what to change. */
export type ApprovableStep = {
  [Name in Step["name"]]: (typeof stepFacts)[Name] extends {
    approval: Approval;
  }
    ? Name
    : never;
}[Step["name"]];
