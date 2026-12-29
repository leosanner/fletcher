import { expect, test } from "vitest";
import {
  approvePrd,
  approveTicketMap,
  askForChanges,
  chooseBuildSettings,
} from "./approvals";
import { exampleReply, exampleRuns } from "./examples";
import { answerText, askRound, sendRound, startRun } from "./questions";
import type { Run } from "./run";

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
