import { expect, test } from "vitest";
import {
  answerQuestion,
  answerText,
  askRound,
  finishQuestions,
  sendRound,
  startRun,
} from "./questions";
import { type Run, runActivity, waitingCount } from "./run";

const opus = { provider: "Claude", name: "Opus" } as const;

const question = (number: number) => ({
  number,
  title: `Question ${number}?`,
  context: "Why it matters.",
  recommendation: `Recommendation ${number}.`,
});

function started(idea = "Let admins invite people by email.") {
  const run = startRun({ id: "new", project: "acme-store", idea, model: opus });
  if (!run) throw new Error("It did not start");
  return run;
}

const asked = () => askRound(started(), [question(1), question(2)]);

const step = (run: Run, name: string) =>
  run.steps.find((one) => one.name === name);

test("a run cannot start with an empty idea", () => {
  for (const idea of ["", "  \n "]) {
    expect(
      startRun({ id: "new", project: "acme-store", idea, model: opus }),
    ).toBeUndefined();
  }
});

test("a new run is named after its idea and has done nothing yet", () => {
  const run = started(
    "Let team admins invite people by email and choose their role.\nMore.",
  );
  expect(run.title).toBe("Let team admins invite people by email");
  expect(run.branch).toBe("feat/let-team-admins-invite-people-by-email");
  expect(run.project).toBe("acme-store");
  expect(run.tickets).toEqual([]);
  expect(run.steps.map((one) => [one.name, one.status])).toEqual([
    ["Questions", "running"],
    ["PRD", "blocked"],
    ["Tickets", "blocked"],
    ["Implementation", "blocked"],
    ["Document", "blocked"],
    ["PR", "blocked"],
  ]);
});

test("an idea of punctuation alone still names its run", () => {
  expect(started(" ... ")).toMatchObject({
    title: "...",
    branch: "feat/new-run",
  });
});

test("a round of questions waits for the developer", () => {
  const run = asked();
  expect(step(run, "Questions")).toMatchObject({
    status: "waiting",
    summary: "Round 1",
  });
  expect(runActivity(run)).toBe("waiting");
  expect(waitingCount(run)).toBe(1);
});

test("an answer can be accepted, written or taken back before sending", () => {
  const answered = (run: Run) => run.questions?.open?.map(answerText);
  let run = answerQuestion(asked(), 1, { accepted: true });
  expect(answered(run)).toEqual(["Recommendation 1.", undefined]);

  run = answerQuestion(run, 1, { written: "My own." });
  run = answerQuestion(run, 2, { written: "   " });
  expect(answered(run)).toEqual(["My own.", undefined]);

  run = answerQuestion(run, 1, undefined);
  expect(answered(run)).toEqual([undefined, undefined]);
});

test("sending accepts what is unanswered and keeps what is written", () => {
  let run = answerQuestion(asked(), 1, { written: "My own." });
  run = answerQuestion(run, 2, { written: " " });
  run = sendRound(run);

  expect(run.questions?.open).toBeNull();
  expect(run.questions?.answered.map((round) => round.map(answerText))).toEqual(
    [["My own.", "Recommendation 2."]],
  );
  expect(step(run, "Questions")?.status).toBe("running");
});

test("after the last round the PRD waits for the developer", () => {
  let run = sendRound(asked());
  run = sendRound(askRound(run, [question(3)]));
  run = finishQuestions(run);

  expect(step(run, "Questions")).toEqual({
    name: "Questions",
    status: "done",
    summary: "3 answered",
  });
  expect(step(run, "PRD")).toEqual({
    name: "PRD",
    status: "waiting",
    summary: "Review it",
  });
  expect(waitingCount(run)).toBe(1);
});
