// Invented data. It must stay consistent with what the integration spike found,
// and the app marks it as example data.
import type { Run, Status, Step } from "./run";

export type Account = {
  name: "Claude" | "GitHub" | "Codex";
  signedIn: boolean;
  /** What to do when not signed in. */
  hint?: string;
};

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

/** The invite tickets, with the given status for each of #13 to #17. */
function inviteTickets(
  statuses: [Status, Status, Status, Status, Status],
): Run["tickets"] {
  const titles = [
    "Invite model and table",
    "Send the invite email",
    "Accept invite page",
    "Invite list in settings",
    "Resend and revoke",
  ];
  return titles.map((title, index) => ({
    number: 13 + index,
    title,
    status: statuses[index],
  }));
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
    tickets: inviteTickets([
      "done",
      "running",
      "waiting",
      "blocked",
      "blocked",
    ]),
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
