import { expect, test } from "vitest";
import {
  approvePrd,
  approveTicketMap,
  askForChanges,
  chooseBuildSettings,
} from "./approvals";
import { exampleMoment, exampleReply, exampleRuns } from "./examples";
import { approveDocs, askForDocChanges } from "./finish";
import { answerPermission, finishImplementationIfDone } from "./implementation";
import {
  answerQuestion,
  answerText,
  askRound,
  sendRound,
  startRun,
} from "./questions";
import { tryAgain } from "./recovery";
import { type Model, type Run, waitingItems } from "./run";

const opus = { provider: "Claude", name: "Opus" } as const;

function started() {
  const run = startRun({
    id: "new",
    project: "acme-store",
    idea: "Let admins invite people by email.",
    model: opus,
  });
  if (!run) throw new Error("It did not start");
  return run;
}

const asked = () =>
  askRound(started(), [
    { number: 1, title: "Why?", context: "So.", recommendation: "Yes." },
  ]);

const step = (run: Run, name: string) =>
  run.steps.find((one) => one.name === name);

test("the example agent asks two rounds and then writes the PRD", () => {
  let run = exampleReply(started());
  expect(run.questions?.open?.map((one) => one.number)).toEqual([
    1, 2, 3, 4, 5,
  ]);
  run = exampleReply(sendRound(run));
  expect(run.questions?.open?.map((one) => one.number)).toEqual([6, 7, 8, 9]);
  run = exampleReply(sendRound(run));
  expect(step(run, "Questions")?.summary).toBe("9 answered");
  expect(step(run, "PRD")).toMatchObject({
    status: "waiting",
    summary: "Review it",
  });
});

test("the example agent says nothing while a round waits", () => {
  const run = asked();
  expect(exampleReply(run)).toBe(run);
});

test("the main example run shows what its questions were answered", () => {
  const main = exampleRuns.find((run) => run.id === "user-invites");
  expect(main?.questions?.answered.flat()).toHaveLength(9);
  expect(main?.questions?.answered[1].map(answerText)).toContain(
    "3 days. Our customers are strict about this.",
  );
});

/** A new run of the example agent, at its PRD. */
function atPrd() {
  let run = exampleReply(started());
  run = exampleReply(sendRound(run));
  return exampleReply(sendRound(run));
}

test("the example agent revises the PRD it is asked to change", () => {
  const written = atPrd();
  expect(written.prd?.spec).toBe(50);
  const run = exampleReply(askForChanges(written, "Links last a day."));
  expect(step(run, "PRD")?.status).toBe("waiting");
  expect(run.prd?.sections.at(-1)).toEqual({
    title: "Changes you asked for",
    text: ["Links last a day."],
  });
  const again = exampleReply(askForChanges(run, "No limit."));
  expect(again.prd?.sections.at(-1)?.text).toEqual([
    "Links last a day.",
    "No limit.",
  ]);
  expect(again.prd?.sections).toHaveLength(run.prd?.sections.length ?? 0);
});

test("the example agent cuts the approved PRD into a ticket map", () => {
  const run = exampleReply(approvePrd(atPrd()));
  expect(step(run, "Tickets")?.status).toBe("waiting");
  expect(run.tickets.map((one) => [one.number, one.blockedBy])).toEqual([
    [51, []],
    [52, [51]],
    [53, [51]],
    [54, [52, 53]],
    [55, [52]],
  ]);
  expect(run.buildSettings).toEqual({
    implementer: { provider: "Claude", name: "Sonnet" },
    atOnce: 3,
  });
});

test("what starts has the session of the implementer's provider", () => {
  const map = exampleReply(approvePrd(atPrd()));
  const started = (name: "Claude" | "Codex") =>
    exampleReply(
      approveTicketMap(
        chooseBuildSettings(map, {
          implementer: { provider: name, name: "Any" },
        }),
      ),
    ).tickets[0].work?.recording;
  expect(started("Claude")).toBe("claude/fix-bug");
  expect(started("Codex")).toBe("codex/fix-bug");
});

test("a new run takes numbers that no other run has", () => {
  const atPrdBeside = (others: Run[]) => {
    let run = exampleReply(started(), others);
    run = exampleReply(sendRound(run), others);
    return exampleReply(sendRound(run), others);
  };
  const first = exampleReply(approvePrd(atPrdBeside(exampleRuns)));
  expect(first.prd?.spec).toBe(50);
  expect(atPrdBeside([...exampleRuns, first]).prd?.spec).toBe(60);
  // Its spec is taken as soon as it is written.
  expect(
    atPrdBeside([...exampleRuns, atPrdBeside(exampleRuns)]).prd?.spec,
  ).toBe(60);
});

/** A new run, its map just approved, built by this model. */
function building(implementer: Model = { provider: "Claude", name: "Sonnet" }) {
  const map = exampleReply(approvePrd(atPrd()));
  return exampleReply(
    approveTicketMap(chooseBuildSettings(map, { implementer })),
  );
}

/** Lets the invented agent work, a second at a time. */
function after(run: Run, seconds: number) {
  let next = run;
  for (let second = 0; second < seconds; second++) next = exampleMoment(next);
  return next;
}

const statusOf = (run: Run) => run.tickets.map((one) => one.status);

test("the example orchestrator accepts a ticket after its work", () => {
  const run = after(building(), 29);
  expect(statusOf(run)[0]).toBe("running");
  const judged = exampleMoment(run);
  expect(judged.orchestrator.verdict).toBe("Accepted #51");
  expect(judged.tickets[0].work).toMatchObject({
    seconds: 30,
    verdict: "Accepted",
    tokens: expect.any(Number),
  });
  expect(statusOf(judged)).toEqual([
    "done",
    "running",
    "running",
    "blocked",
    "blocked",
  ]);
  expect(judged.tickets[1].work?.recording).toBe("claude/fix-bug");
});

test("two of the example tickets ask for a permission, and go on", () => {
  let run = after(building(), 45);
  expect(waitingItems(run)).toMatchObject([{ number: 52 }, { number: 53 }]);
  expect(run.tickets[2].permission).toEqual({
    wants: "write a file outside this ticket’s worktree",
    where: "~/shared/emails/invite.html",
  });
  run = answerPermission(run, 52, "allowed");
  run = answerPermission(run, 53, "denied");
  run = after(run, 120);
  expect(statusOf(run)).toEqual(["done", "done", "done", "done", "done"]);
});

test("a Codex ticket never asks for a permission", () => {
  const run = after(building({ provider: "Codex", name: "Any" }), 120);
  expect(run.tickets.some((one) => one.permission)).toBe(false);
  expect(statusOf(run)).toEqual(["done", "done", "done", "done", "done"]);
});

test("a ticket that was under way ends some time from where it is", () => {
  const main = exampleRuns[0];
  const run = after(exampleReply(answerPermission(main, 15, "allowed")), 30);
  expect(statusOf(run)).toEqual(["done", "done", "done", "running", "running"]);
});

test("nothing happens to a run with nothing running", () => {
  const run = exampleReply(approvePrd(atPrd()));
  expect(exampleMoment(run)).toBe(run);
});

/** A new run, all its tickets done, with its docs waiting. */
function atDocs() {
  let run = after(building(), 45);
  run = answerPermission(run, 52, "allowed");
  run = answerPermission(run, 53, "allowed");
  return after(run, 120);
}

test("the example agent writes the docs once the tickets are done", () => {
  const run = atDocs();
  expect(step(run, "Document")).toMatchObject({
    status: "waiting",
    summary: "Review docs",
  });
  expect(run.docs?.files.map((file) => file.name)).toEqual([
    "README.md",
    "technical.md",
    "CHANGELOG.md",
  ]);
  expect(run.docs?.files[0].text).toContain("## Sending an invite");
  expect(exampleMoment(run)).toBe(run);
});

test("the example agent revises the docs it is asked to change", () => {
  const run = exampleReply(askForDocChanges(atDocs(), "Name the roles."));
  expect(step(run, "Document")?.status).toBe("waiting");
  expect(run.docs?.files[0].text).toContain(
    "## Changes you asked for\n\n- Name the roles.",
  );
  const again = exampleReply(askForDocChanges(run, "Shorter."));
  expect(again.docs?.files[0].text).toContain("- Name the roles.\n- Shorter.");
  expect(again.docs?.files[0].text.match(/## Changes/g)).toHaveLength(1);
});

test("the example agent opens the pull request, and its checks pass", () => {
  let run = exampleReply(approveDocs(atDocs()));
  expect(run.pr).toMatchObject({
    number: 56,
    title: "feat: let admins invite people by email",
    spec: 50,
    into: "main",
  });
  expect(step(run, "PR")?.summary).toBe("0/4 checks");
  run = after(run, 5);
  expect(step(run, "PR")?.summary).toBe("1/4 checks");
  run = after(run, 15);
  expect(step(run, "PR")?.summary).toBe("4/4 checks");
  expect(exampleMoment(run)).toBe(run);
});

test("another example run finishes with docs of its own tickets", () => {
  const csv = exampleRuns.find((run) => run.id === "export-to-csv");
  if (!csv) throw new Error("It is not there");
  const written = after(exampleReply(csv), 120);
  expect(written.docs?.files[0].text).toContain("## Write the CSV file");
  const open = exampleReply(approveDocs(written));
  // Its spec is #20, its tickets #21 to #23.
  expect(open.pr).toMatchObject({ number: 24, spec: 20 });
});

test("an example pull request names what its run adds", () => {
  const main = exampleRuns.find((run) => run.id === "user-invites");
  if (!main) throw new Error("It is not there");
  let run = after(exampleReply(answerPermission(main, 15, "allowed")), 150);
  run = exampleReply(approveDocs(run));
  expect(run.pr?.title).toBe("feat: add user invites");
});

test("the docs of a run with skipped tickets say only what was built", () => {
  const map = building();
  const run = exampleReply(
    finishImplementationIfDone({
      ...map,
      tickets: map.tickets.map((ticket, index) => ({
        ...ticket,
        status: index === 0 ? "done" : "skipped",
      })),
    }),
  );
  expect(run.docs?.files[0].text).toContain("## Invite model and table");
  expect(run.docs?.files[0].text).not.toContain("## Accept invite page");
});

/** Everything the invented agent wrote about the invite feature. */
const written = (run: Run) =>
  JSON.stringify([run.prd?.sections, run.docs?.files]);

test("a new run's PRD and docs say how long a link lasts as it was answered", () => {
  const run = atDocs();
  expect(written(run)).toContain("7 days, and an admin can send a new one.");
  expect(written(run)).not.toContain("3 days");
});

test("an answer in the developer's words reaches the PRD", () => {
  let run = exampleReply(sendRound(exampleReply(started())));
  run = answerQuestion(run, 7, { written: "A single day." });
  run = exampleReply(sendRound(run));
  expect(written(run)).toContain("A single day.");
  expect(written(run)).not.toContain("7 days");
});

test("every finished step of an example run has something to show", () => {
  for (const run of exampleRuns) {
    const rounds = run.questions?.answered.flat();
    expect(step(run, "Questions")?.summary).toBe(`${rounds?.length} answered`);
    expect(step(run, "PRD")?.summary).toBe(`Spec #${run.prd?.spec}`);
    expect(run.prd?.sections).not.toHaveLength(0);
    expect(run.buildSettings).toBeDefined();
  }
});

test("only the invite feature's tickets ask and are rejected", () => {
  const pricing = exampleRuns.find((run) => run.id === "new-pricing-page");
  if (!pricing) throw new Error("It is not there");
  const run = after(exampleReply(tryAgain(pricing, 32, "")), 120);
  expect(run.tickets.some((one) => one.permission)).toBe(false);
  expect(statusOf(run)).toEqual(["done", "done", "done", "done"]);
});

test("a run's time goes on with the invented work, to the pull request", () => {
  expect(building().elapsedSeconds).toBe(0);
  expect(after(building(), 30).elapsedSeconds).toBe(30);
  const open = exampleReply(approveDocs(atDocs()));
  expect(after(open, 20).elapsedSeconds).toBe(open.elapsedSeconds + 20);
});
