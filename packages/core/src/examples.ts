// Invented data. It must stay consistent with what the integration spike found,
// and the app marks it as example data. The sessions are the spike's own
// recordings, so what they work on is not what the tickets describe. Nor can one
// recording show all a ticket says happened: #21 replays the subagent, and not
// the stopped turn.
import { proposeTickets } from "./approvals";
import { exampleDocFiles, linkLife } from "./exampleDocs";
import { describedSpec, isOtherSpec } from "./exampleSpecs";
import { openPr, passCheck, passOpenTime, writeDocs } from "./finish";
import { acceptTicket, askPermission, passTime } from "./implementation";
import { askRound, finishQuestions } from "./questions";
import { rejectTicket, startNextAttempts } from "./recovery";
import {
  type Answer,
  type Model,
  type Prd,
  type Question,
  type Run,
  type Step,
  type Ticket,
  ticketOf,
} from "./run";
import { stepStatus, withStep } from "./steps";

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

/** The models that can be chosen for a role. */
export const exampleModels: Model[] = [opus, sonnet, codex];

/** The model that asks the questions of a new run. */
export const examplePlanningModel = opus;

function ask(
  number: number,
  title: string,
  context: string,
  recommendation: string,
): Question {
  return { number, title, context, recommendation };
}

/** What the invented agent asks, round by round, whatever the idea is. */
const exampleRounds: Question[][] = [
  [
    ask(
      1,
      "Who is this for?",
      "It decides who sees the invite page.",
      "Team admins on a paid plan.",
    ),
    ask(
      2,
      "How is an invite sent?",
      "By email, or as a link to copy.",
      "By email, with a link.",
    ),
    ask(
      3,
      "Which roles can be given?",
      "The team already has members and admins.",
      "Member or admin.",
    ),
    ask(
      4,
      "Can an invite be revoked?",
      "One may go to the wrong address.",
      "Yes, from the settings page.",
    ),
    ask(
      5,
      "What is out of scope?",
      "Naming it keeps the tickets small.",
      "Bulk invites from a file.",
    ),
  ],
  [
    ask(
      6,
      "Who can send an invite?",
      "Any member, or only admins?",
      "Only admins. It is easier to open up later than to take away.",
    ),
    ask(
      7,
      "How long does a link last?",
      "A link that never expires is a risk if the email leaks.",
      "7 days, and an admin can send a new one.",
    ),
    ask(
      8,
      "What if the person already has an account?",
      "They could join at once or confirm first.",
      "They confirm first, so nobody joins a team by accident.",
    ),
    ask(
      9,
      "Is there a limit on open invites?",
      "Without one, a mistake could email hundreds of people.",
      "Yes, 50 per team.",
    ),
  ],
];

/** The spec of a new run: the next ten that no other run has a number in. */
function nextSpec(others: Run[]) {
  const taken = others.flatMap((other) => [
    other.prd?.spec ?? 0,
    ...other.tickets.map((ticket) => ticket.number),
  ]);
  // The example runs have numbers below 50.
  return Math.floor(Math.max(40, ...taken) / 10) * 10 + 10;
}

/** The PRD the invented agent writes, whatever the idea is. */
function examplePrd(
  spec: number,
  model: Model,
  questions: Run["questions"],
): Prd {
  return {
    spec,
    model,
    changesAsked: [],
    sections: [
      {
        title: "Problem",
        text: "Admins add teammates by asking support, which takes a day and leaves no record of who invited whom.",
      },
      {
        title: "Solution",
        text: "An admin enters an email and picks a role. The person gets a link, confirms, and joins the team. Links can be revoked from settings.",
      },
      {
        title: "User stories",
        text: [
          "As an admin, I invite someone by email and choose their role.",
          "As an admin, I see open invites and can resend or revoke them.",
          "As an invited person, I see who invited me before I join.",
          "As an invited person with an old link, I learn how to get a new one.",
        ],
      },
      {
        title: "Decisions",
        text: `Only admins can invite. A team can have 50 open invites. Someone who already has an account confirms before joining. How long a link lasts: ${linkLife(questions)}`,
      },
      {
        title: "Testing",
        text: "Each story is tested through the public API. The email provider is replaced by a fake.",
      },
      {
        title: "Out of scope",
        text: "Bulk invites from a file, and invites by shared link.",
      },
    ],
  };
}

const changesTitle = "Changes you asked for";

/** The PRD again, saying what was changed, to be approved. */
function revisePrd(run: Run, prd: Prd): Run {
  const sections = [
    ...prd.sections.filter((section) => section.title !== changesTitle),
    { title: changesTitle, text: prd.changesAsked },
  ];
  return withStep({ ...run, prd: { ...prd, sections } }, "PRD", {
    status: "waiting",
  });
}

/** The tickets of the invented spec, numbered after it. */
function exampleTickets(spec: number) {
  const ticket = (
    place: number,
    title: string,
    whatToBuild: string,
    ...blockedBy: number[]
  ) => ({
    number: spec + place,
    title,
    whatToBuild,
    blockedBy: blockedBy.map((blocker) => spec + blocker),
  });
  return [
    ticket(
      1,
      "Invite model and table",
      "A table for invites and the rules for who can create one.",
    ),
    ticket(
      2,
      "Send the invite email",
      "Creating an invite sends an email with its link. A failed send is shown and can be sent again.",
      1,
    ),
    ticket(
      3,
      "Accept invite page",
      "Opening an invite link shows who invited you and lets you join the team. An expired link explains what to do next.",
      1,
    ),
    ticket(
      4,
      "Invite list in settings",
      "Settings lists the pending invites, with who sent each and when it expires.",
      2,
      3,
    ),
    ticket(
      5,
      "Resend and revoke",
      "A pending invite can be sent again or withdrawn.",
      2,
    ),
  ] satisfies Parameters<typeof proposeTickets>[1];
}

/** Gives each running ticket a session to show, of its model's provider. */
function withSessions(run: Run): Run {
  const session = (ticket: Ticket) =>
    ticket.model.provider === "Codex" ? "codex/fix-bug" : "claude/fix-bug";
  return {
    ...run,
    tickets: run.tickets.map((ticket) =>
      ticket.status === "running" && ticket.work && !ticket.work.recording
        ? {
            ...ticket,
            work: { ...ticket.work, recording: session(ticket) },
          }
        : ticket,
    ),
  };
}

/**
 * The invented agent ends its work each time this many seconds of it have
 * passed: a new ticket after them, one under way before then.
 */
const workSeconds = 30;

/**
 * What two of the tickets of an invented spec ask, by their place in it, and
 * after how many seconds. Codex never asks.
 */
const exampleRequests: Record<
  number,
  { after: number; wants: string; where: string }
> = {
  2: {
    after: 6,
    wants: "run a command outside this ticket’s worktree",
    where: "npm run preview, in ~/shared/emails",
  },
  3: {
    after: 9,
    wants: "write a file outside this ticket’s worktree",
    where: "~/shared/emails/invite.html",
  },
};

/**
 * The ticket of an invented spec, by its place in it, whose first attempt the
 * invented orchestrator rejects.
 */
const rejectedOnce = 5;

/**
 * The spec of a run that builds the invented invite feature, whose tickets the
 * invented agent knows by their place in it.
 */
const inviteSpec = ({ prd }: Run) =>
  prd && !isOtherSpec(prd.spec) ? prd.spec : undefined;

/** What the invented agent does with a running ticket at this second of work. */
function exampleWork(run: Run, ticket: Ticket): Run {
  const { number, model, permission, work } = ticket;
  if (ticket.status !== "running" || !work) return run;
  const spec = inviteSpec(run);
  const place = spec === undefined ? undefined : number - spec;
  const asks = place === undefined ? undefined : exampleRequests[place];
  // A ticket that was under way before is past the second to ask at.
  if (
    asks &&
    !permission &&
    model.provider === "Claude" &&
    work.seconds === asks.after
  ) {
    return askPermission(run, number, asks);
  }
  // One that has only just started has nothing to show.
  if (work.seconds === 0 || work.seconds % workSeconds !== 0) return run;
  const result = {
    commits: work.commits + 2,
    tokens: 30_000 + work.seconds * 40,
  };
  if (place === rejectedOnce && !work.rejections) {
    return rejectTicket(
      run,
      number,
      "An invite that was revoked can still be sent again.",
      result,
    );
  }
  return acceptTicket(run, number, result);
}

const exampleChecks = ["Lint", "Typecheck", "Tests", "Smoke test"];

/** How long each check of an invented pull request takes after the one before. */
const checkSeconds = 5;

/**
 * The title of an example run names what it adds; that of a new run is the
 * developer's own words.
 */
function examplePrTitle({ id, title }: Run) {
  // An abbreviation, such as "API", keeps its capitals.
  const words = /^\p{Lu}{2}/u.test(title)
    ? title
    : title.charAt(0).toLowerCase() + title.slice(1);
  const example = exampleRuns.some((run) => run.id === id);
  return `feat: ${example ? "add " : ""}${words}`;
}

/** The pull request of a run that has its docs, the next number after its own. */
function examplePr(run: Run): Run {
  const numbers = run.tickets.map((ticket) => ticket.number);
  // Without a PRD, the tickets are numbered right after their spec.
  const spec = run.prd?.spec ?? Math.min(...numbers) - 1;
  const commits = run.tickets
    .filter((ticket) => ticket.status === "done")
    .reduce((sum, ticket) => sum + (ticket.work?.commits ?? 0), 0);
  return openPr(run, {
    number: Math.max(spec, ...numbers) + 1,
    title: examplePrTitle(run),
    spec,
    into: "main",
    // One more, for the docs.
    commits: commits + 1,
    checks: exampleChecks,
  });
}

/** A second of the invented checks: one passes every few of them. */
function exampleCheck(run: Run): Run {
  const waiting = run.pr?.checks.find((check) => !check.passed);
  if (!run.pr || !waiting) return run;
  const later = passOpenTime(run, 1);
  const seconds = run.pr.seconds + 1;
  return seconds % checkSeconds === 0 ? passCheck(later, waiting.name) : later;
}

/**
 * One second of the invented implementation: a rejected attempt is retried, the
 * work goes on, a ticket may ask for a permission, and the orchestrator judges
 * what has ended, with the docs following the last ticket. Later, one second of
 * the pull request's checks.
 */
export function exampleMoment(run: Run): Run {
  if (stepStatus(run, "PR") === "running") return exampleCheck(run);
  if (stepStatus(run, "Implementation") !== "running") return run;
  const later = passTime(startNextAttempts(run), 1);
  if (later === run) return run;
  const worked = withSessions(
    later.tickets.reduce((next, { number }) => {
      const ticket = ticketOf(next, number);
      return ticket ? exampleWork(next, ticket) : next;
    }, later),
  );
  // The last ticket done, the docs follow.
  return stepStatus(worked, "Implementation") === "done"
    ? exampleReply(worked)
    : worked;
}

/**
 * What the invented agent does next: the next round or the PRD, a revised PRD,
 * the ticket map, a session for what has started, the docs or the pull request.
 * Nothing while the run waits for the developer.
 */
export function exampleReply(run: Run, others: Run[] = []): Run {
  if (run.questions && stepStatus(run, "Questions") === "running") {
    const next = exampleRounds[run.questions.answered.length];
    if (next) return askRound(run, next);
    return finishQuestions(
      run,
      examplePrd(nextSpec(others), run.questions.model, run.questions),
    );
  }
  if (run.prd && stepStatus(run, "PRD") === "running") {
    return revisePrd(run, run.prd);
  }
  if (run.prd && stepStatus(run, "Tickets") === "running") {
    return proposeTickets(run, exampleTickets(run.prd.spec), {
      implementer: sonnet,
      atOnce: 3,
    });
  }
  if (stepStatus(run, "Implementation") === "running") return withSessions(run);
  if (stepStatus(run, "Document") === "running") {
    return writeDocs(run, exampleDocFiles(run, inviteSpec(run) !== undefined));
  }
  if (stepStatus(run, "PR") === "running") return examplePr(run);
  return run;
}

/** The questions of a run that is past them, one answered in own words. */
function answeredQuestions(model: Model): Run["questions"] {
  const own: Record<number, Answer> = {
    7: { written: "3 days. Our customers are strict about this." },
  };
  return {
    model,
    open: null,
    answered: exampleRounds.map((round) =>
      round.map((question) => ({
        ...question,
        answer: own[question.number] ?? { accepted: true },
      })),
    ),
  };
}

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
    elapsedSeconds: 41 * 60,
    orchestrator: { model: opus, verdict: "Accepted #13" },
    steps: implementing(12, exampleRounds.flat().length, 5),
    questions: answeredQuestions(opus),
    prd: examplePrd(12, opus, answeredQuestions(opus)),
    buildSettings: { implementer: sonnet, atOnce: 3 },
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
        permission: {
          wants: "write a file outside this ticket’s worktree",
          where: "~/shared/emails/invite.html",
        },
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
    elapsedSeconds: 34 * 60,
    orchestrator: { model: opus, verdict: "Accepted #21" },
    steps: implementing(20, 6, 3),
    ...describedSpec(20, opus, codex),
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
    elapsedSeconds: 58 * 60,
    orchestrator: { model: opus, verdict: "Rejected #32 twice" },
    steps: implementing(30, 7, 4),
    ...describedSpec(30, opus, sonnet),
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
          rejections: [
            "No test covers a plan that has no yearly price.",
            "The yearly price is shown without saying it is billed once a year.",
          ],
        },
        problem: { kind: "rejected" },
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
    elapsedSeconds: 20 * 60,
    orchestrator: { model: opus },
    steps: implementing(40, 4, 2),
    ...describedSpec(40, opus, sonnet),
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
        // The message is the one in the recording.
        problem: {
          kind: "session-error",
          explanation:
            "Claude could not find the model chosen for implementers.",
          message:
            "There's an issue with the selected model (fletcher-no-such-model). It may not exist or you may not have access to it.",
          before: "The session started, but the agent did no work.",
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
