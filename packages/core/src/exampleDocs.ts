// The docs the invented agent writes. Invented, like the rest of examples.ts.
import type { DocFile, Run } from "./run";

const file = (name: string, lines: string[]): DocFile => ({
  name,
  change: "new",
  text: lines.join("\n"),
});

/** The docs of the invented spec, which a PRD is about. */
const inviteDocs = (): DocFile[] => [
  file("README.md", [
    "# User invites",
    "",
    "Admins invite people to their team by email. The person sees who invited them, confirms, and joins with the role the admin picked.",
    "",
    "## Sending an invite",
    "",
    "Settings, then Team, then Invite. Enter an email and choose Member or Admin. A team can have 50 open invites.",
    "",
    "## Links",
    "",
    "A link lasts 3 days. After that it explains how to ask for a new one. Admins can resend or revoke an open invite at any time.",
    "",
    "## Example",
    "",
    "```ts",
    "await sendInvite({",
    '  team: "acme",',
    '  email: "sam@example.com",',
    '  role: "member",',
    "});",
    "```",
  ]),
  file("technical.md", [
    "# User invites: technical notes",
    "",
    "## Data",
    "",
    "One `invites` table: the team, the email, the role, who sent it and when it expires.",
    "",
    "## Rules",
    "",
    "- Only admins create, resend and revoke invites.",
    "- A revoked or expired invite cannot be accepted.",
    "- A failed email is shown, and can be sent again.",
    "",
    "## Limits",
    "",
    "| What | Limit |",
    "| --- | --- |",
    "| Open invites for a team | 50 |",
    "| Days a link lasts | 3 |",
  ]),
  file("CHANGELOG.md", [
    "# Changelog",
    "",
    "## User invites",
    "",
    "- Invite people to a team by email.",
    "- See, resend and revoke pending invites in settings.",
  ]),
];

/** Docs of what a run built, when its PRD does not say what that was. */
function ticketDocs({ title, tickets }: Run): DocFile[] {
  const built = tickets.filter((ticket) => ticket.status === "done");
  return [
    file("README.md", [
      `# ${title}`,
      ...built.flatMap((ticket) => [
        "",
        `## ${ticket.title}`,
        "",
        ticket.whatToBuild,
      ]),
    ]),
    file("CHANGELOG.md", [
      "# Changelog",
      "",
      `## ${title}`,
      "",
      ...built.map((ticket) => `- ${ticket.title} (#${ticket.number})`),
    ]),
  ];
}

const changesHeading = "## Changes you asked for";

/** The docs to write: the first time, or again with what was asked for. */
export function exampleDocFiles(run: Run): DocFile[] {
  if (!run.docs) {
    const all = run.tickets.every((ticket) => ticket.status === "done");
    return run.prd && all ? inviteDocs() : ticketDocs(run);
  }
  const asked = run.docs.changesAsked.map(
    // A list item is one line.
    (note) => `- ${note.replace(/\s+/g, " ")}`,
  );
  return run.docs.files.map((doc) => {
    if (doc.name !== "README.md") return doc;
    const [before] = doc.text.split(`\n\n${changesHeading}`);
    return {
      ...doc,
      text: [before, "", changesHeading, "", ...asked].join("\n"),
    };
  });
}
