// Invented data. It must stay consistent with what the integration spike found,
// and the app marks it as example data.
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
        seconds: 544,
      },
      {
        number: 14,
        title: "Send the invite email",
        status: "running",
        blockedBy: [13],
        model: sonnet,
        seconds: 372,
      },
      {
        number: 15,
        title: "Accept invite page",
        status: "waiting",
        blockedBy: [13],
        model: sonnet,
        seconds: 220,
      },
      {
        number: 16,
        title: "Invite list in settings",
        status: "blocked",
        blockedBy: [14, 15],
        model: sonnet,
      },
      {
        number: 17,
        title: "Resend and revoke",
        status: "blocked",
        blockedBy: [14],
        model: sonnet,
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
        seconds: 700,
      },
      {
        number: 22,
        title: "Write the CSV file",
        status: "running",
        blockedBy: [21],
        model: codex,
        seconds: 242,
      },
      {
        number: 23,
        title: "Export button",
        status: "blocked",
        blockedBy: [22],
        model: codex,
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
        seconds: 611,
      },
      {
        number: 32,
        title: "Yearly and monthly prices",
        status: "waiting",
        blockedBy: [31],
        model: sonnet,
        seconds: 1328,
      },
      {
        number: 33,
        title: "Link from the home page",
        status: "blocked",
        blockedBy: [32],
        model: sonnet,
      },
      // Unrelated to the failed ticket, so it keeps running.
      {
        number: 34,
        title: "Questions and answers",
        status: "running",
        blockedBy: [31],
        model: sonnet,
        seconds: 1231,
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
        seconds: 95,
      },
      {
        number: 42,
        title: "Send the message",
        status: "blocked",
        blockedBy: [41],
        model: sonnet,
      },
    ],
  },
];
