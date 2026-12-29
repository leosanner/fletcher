// Invented data. It must stay consistent with what the integration spike found,
// and the app marks it as example data. The sessions are the spike's own
// recordings, so what they work on is not what the tickets describe. Nor can one
// recording show all a ticket says happened: #21 replays the subagent, and not
// the stopped turn.
import type { Model, Run, Step } from "./run";

export type Account = { name: "Claude" | "GitHub" | "Codex" } & (
  | { signedIn: true }
  /** `hint` says what to do to sign in. */
  | { signedIn: false; hint: string }
);

// As the design draws it, although one example run is on Codex.
export const exampleAccounts: Account[] = [
  { name: "Claude", signedIn: true },
  { name: "GitHub", signedIn: true },
  { name: "Codex", signedIn: false, hint: "Run codex login to use it" },
];

const opus: Model = { provider: "Claude", name: "Opus" };
const sonnet: Model = { provider: "Claude", name: "Sonnet" };
const codex: Model = { provider: "Codex", name: "gpt-6.2-sol" };

/** The steps of a run that has reached implementation. */
function implementing(spec: number, answered: number, tickets: number): Step[] {
  return [
    { name: "Questions", status: "done", summary: `${answered} answered` },
    { name: "PRD", status: "done", summary: `Spec #${spec}` },
    { name: "Tickets", status: "done", summary: `${tickets} created` },
    { name: "Implementation", status: "running" },
    { name: "Document", status: "blocked" },
    { name: "PR", status: "blocked" },
  ];
}

export const exampleRuns: Run[] = [
  {
    // The main run. One ticket asks for a permission.
    id: "user-invites",
    project: "acme-store",
    title: "User invites",
    branch: "feat/user-invites",
    elapsedMinutes: 41,
    orchestrator: { model: opus, verdict: "Accepted #13" },
    steps: implementing(12, 9, 5),
    tickets: [
      {
        number: 13,
        title: "Invite model and table",
        status: "done",
        blockedBy: [],
        model: sonnet,
        whatToBuild:
          "A table for invites and the rules for who can create one.",
        work: {
          recording: "claude/fix-bug",
          seconds: 544,
          attempt: 1,
          commits: 3,
          tokens: 48210,
          verdict: "Accepted",
        },
      },
      {
        number: 14,
        title: "Send the invite email",
        status: "running",
        blockedBy: [13],
        model: sonnet,
        whatToBuild:
          "Creating an invite sends an email with its link. A failed send is shown and can be sent again.",
        work: {
          recording: "claude/subagent",
          seconds: 372,
          attempt: 1,
          commits: 1,
          tokens: "after-turn",
        },
      },
      {
        number: 15,
        title: "Accept invite page",
        status: "waiting",
        blockedBy: [13],
        model: sonnet,
        whatToBuild:
          "Opening an invite link shows who invited you and lets you join the team. An expired link explains what to do next.",
        work: {
          recording: "claude/minimal",
          seconds: 220,
          attempt: 1,
          commits: 2,
          tokens: "after-turn",
        },
      },
      {
        number: 16,
        title: "Invite list in settings",
        status: "blocked",
        blockedBy: [14, 15],
        model: sonnet,
        whatToBuild:
          "Settings lists the pending invites, with who sent each and when it expires.",
      },
      {
        number: 17,
        title: "Resend and revoke",
        status: "blocked",
        blockedBy: [14],
        model: sonnet,
        whatToBuild: "A pending invite can be sent again or withdrawn.",
      },
    ],
  },
  {
    // Implemented on Codex, so no ticket ever asks for a permission.
    id: "export-to-csv",
    project: "acme-store",
    title: "Export to CSV",
    branch: "feat/export-to-csv",
    elapsedMinutes: 34,
    orchestrator: { model: opus, verdict: "Accepted #21" },
    steps: implementing(20, 6, 3),
    tickets: [
      {
        number: 21,
        title: "Choose the columns",
        status: "done",
        blockedBy: [],
        model: codex,
        whatToBuild:
          "Let the developer choose which columns go into the export.",
        work: {
          recording: "codex/subagent",
          seconds: 700,
          attempt: 1,
          commits: 3,
          tokens: {
            notReported:
              "You stopped one turn, and Codex reports no tokens for a stopped turn.",
          },
          subagents: {
            count: 1,
            notReported:
              "It also shows that a subagent ran, but not what it did.",
          },
          verdict: "Accepted",
        },
      },
      {
        number: 22,
        title: "Write the CSV file",
        status: "running",
        blockedBy: [21],
        model: codex,
        whatToBuild: "Turn the chosen columns and rows into a CSV file.",
        work: {
          recording: "codex/fix-bug",
          seconds: 242,
          attempt: 1,
          commits: 1,
          tokens: "after-turn",
        },
      },
      {
        number: 23,
        title: "Export button",
        status: "blocked",
        blockedBy: [22],
        model: codex,
        whatToBuild: "A button on the list that downloads the export.",
      },
    ],
  },
  {
    // A ticket failed twice.
    id: "new-pricing-page",
    project: "landing-site",
    title: "New pricing page",
    branch: "feat/new-pricing-page",
    elapsedMinutes: 58,
    orchestrator: { model: opus, verdict: "Rejected #32 twice" },
    steps: implementing(30, 7, 4),
    tickets: [
      {
        number: 31,
        title: "Plan comparison table",
        status: "done",
        blockedBy: [],
        model: sonnet,
        whatToBuild: "A table that compares what each plan includes.",
        work: {
          recording: "claude/fix-bug",
          seconds: 611,
          attempt: 1,
          commits: 2,
          tokens: 39540,
          verdict: "Accepted",
        },
      },
      {
        number: 32,
        title: "Yearly and monthly prices",
        status: "waiting",
        blockedBy: [31],
        model: sonnet,
        whatToBuild:
          "A switch between yearly and monthly prices, showing what a year saves.",
        work: {
          recording: "claude/interrupt",
          seconds: 1328,
          attempt: 2,
          commits: 4,
          tokens: 91877,
          verdict: "Rejected",
        },
      },
      {
        number: 33,
        title: "Link from the home page",
        status: "blocked",
        blockedBy: [32],
        model: sonnet,
        whatToBuild: "The home page links to the pricing page from its header.",
      },
      // Unrelated to the failed ticket, so it keeps running.
      {
        number: 34,
        title: "Questions and answers",
        status: "running",
        blockedBy: [31],
        model: sonnet,
        whatToBuild:
          "The questions people ask before paying, each with a short answer.",
        work: {
          recording: "claude/subagent",
          seconds: 1231,
          attempt: 1,
          commits: 2,
          tokens: "after-turn",
        },
      },
    ],
  },
  {
    // A session ended with an error.
    id: "contact-form",
    project: "landing-site",
    title: "Contact form",
    branch: "feat/contact-form",
    elapsedMinutes: 20,
    orchestrator: { model: opus },
    steps: implementing(40, 4, 2),
    tickets: [
      {
        number: 41,
        title: "Form and validation",
        status: "waiting",
        blockedBy: [],
        model: sonnet,
        whatToBuild:
          "A form for name, email and message that says what is missing before sending.",
        work: {
          recording: "claude/error",
          seconds: 95,
          attempt: 1,
          commits: 0,
          tokens: {
            notReported:
              "The session ended with an error, and no usage came with it.",
          },
        },
      },
      {
        number: 42,
        title: "Send the message",
        status: "blocked",
        blockedBy: [41],
        model: sonnet,
        whatToBuild:
          "Send the message to the site's inbox and confirm that it left.",
      },
    ],
  },
];
