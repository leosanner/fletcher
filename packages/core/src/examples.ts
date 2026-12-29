// Invented data. It must stay consistent with what the integration spike found,
// and the app marks it as example data.
import type { Run, Step } from "./run";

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

/** The steps of a run that has reached implementation. */
function implementing(): Step[] {
  return [
    { name: "Questions", status: "done" },
    { name: "PRD", status: "done" },
    { name: "Tickets", status: "done" },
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
    steps: implementing(),
    tickets: [
      { number: 13, title: "Invite model and table", status: "done" },
      { number: 14, title: "Send the invite email", status: "running" },
      { number: 15, title: "Accept invite page", status: "waiting" },
      { number: 16, title: "Invite list in settings", status: "blocked" },
      { number: 17, title: "Resend and revoke", status: "blocked" },
    ],
  },
  {
    // Runs on Codex, so it never asks for a permission.
    id: "export-to-csv",
    project: "acme-store",
    title: "Export to CSV",
    branch: "feat/export-to-csv",
    elapsedMinutes: 34,
    steps: implementing(),
    tickets: [
      { number: 21, title: "Choose the columns", status: "done" },
      { number: 22, title: "Write the CSV file", status: "running" },
      { number: 23, title: "Export button", status: "blocked" },
    ],
  },
  {
    // A ticket failed twice.
    id: "new-pricing-page",
    project: "landing-site",
    title: "New pricing page",
    branch: "feat/new-pricing-page",
    elapsedMinutes: 58,
    steps: implementing(),
    tickets: [
      { number: 31, title: "Plan comparison table", status: "done" },
      { number: 32, title: "Yearly and monthly prices", status: "waiting" },
      { number: 33, title: "Link from the home page", status: "blocked" },
      // Unrelated to the failed ticket, so it keeps running.
      { number: 34, title: "Questions and answers", status: "running" },
    ],
  },
  {
    // A session ended with an error.
    id: "contact-form",
    project: "landing-site",
    title: "Contact form",
    branch: "feat/contact-form",
    elapsedMinutes: 20,
    steps: implementing(),
    tickets: [
      { number: 41, title: "Form and validation", status: "waiting" },
      { number: 42, title: "Send the message", status: "blocked" },
    ],
  },
];
