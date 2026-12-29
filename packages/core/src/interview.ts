// The Questions step: what starting a run, answering and sending change.
import type {
  Answer,
  Interview,
  Model,
  Question,
  Round,
  Run,
  Step,
} from "./run";

const stepNames: Step["name"][] = [
  "Questions",
  "PRD",
  "Tickets",
  "Implementation",
  "Document",
  "PR",
];

/** A title ends at the last whole word within this many characters. */
const titleLength = 40;

function titleOf(idea: string) {
  const [first, ...words] = idea.split("\n")[0].split(/\s+/).filter(Boolean);
  let title = first;
  for (const word of words) {
    if (`${title} ${word}`.length > titleLength) break;
    title = `${title} ${word}`;
  }
  return title.replace(/[.,:;!?]+$/, "");
}

const slug = (title: string) =>
  title
    .toLowerCase()
    .replace(/[^\p{Letter}\p{Number}]+/gu, "-")
    .replace(/^-|-$/g, "") || "new-run";

/**
 * A run of the idea, about to be asked about. There is none for an empty idea.
 * Its title and branch stand in for the ones an agent would choose.
 */
export function startRun({
  id,
  project,
  idea,
  model,
}: {
  id: string;
  project: string;
  idea: string;
  model: Model;
}): Run | undefined {
  if (!idea.trim()) return undefined;
  const title = titleOf(idea.trim());
  return {
    id,
    project,
    title,
    branch: `feat/${slug(title)}`,
    elapsedMinutes: 0,
    orchestrator: { model },
    steps: stepNames.map((name) => ({
      name,
      status: name === "Questions" ? "running" : "blocked",
    })),
    tickets: [],
    interview: { model, answered: [], open: null },
  };
}

/** What a question is answered with, if it is. A blank answer is none. */
export function answerText({
  answer,
  recommendation,
}: Question & { answer?: Answer }): string | undefined {
  if (!answer) return undefined;
  if ("accepted" in answer) return recommendation;
  return answer.written.trim() || undefined;
}

const withStep = (run: Run, name: Step["name"], change: Partial<Step>) => ({
  ...run,
  steps: run.steps.map((step) =>
    step.name === name ? { ...step, ...change } : step,
  ),
});

const withInterview = (run: Run, change: Partial<Interview>): Run =>
  run.interview ? { ...run, interview: { ...run.interview, ...change } } : run;

/** The agent asks a round, which then waits for the developer. */
export function askRound(run: Run, questions: Round): Run {
  const round = (run.interview?.answered.length ?? 0) + 1;
  return withStep(withInterview(run, { open: questions }), "Questions", {
    status: "waiting",
    summary: `Round ${round}`,
  });
}

/** Sets or, without an answer, takes back the answer to an open question. */
export function answerQuestion(
  run: Run,
  number: number,
  answer: Answer | undefined,
): Run {
  const open = run.interview?.open;
  if (!open) return run;
  return withInterview(run, {
    open: open.map((question) =>
      question.number === number ? { ...question, answer } : question,
    ),
  });
}

/** Accepts the recommendation for what is unanswered, and sends the round. */
export function sendRound(run: Run): Run {
  const { open, answered } = run.interview ?? {};
  if (!open || !answered) return run;
  const sent: Round = open.map((question) =>
    answerText(question) === undefined
      ? { ...question, answer: { accepted: true } }
      : question,
  );
  return withStep(
    withInterview(run, { answered: [...answered, sent], open: null }),
    "Questions",
    { status: "running" },
  );
}

/** The idea is clear: the PRD is written and waits to be approved. */
export function finishQuestions(run: Run, spec: number): Run {
  const count = run.interview?.answered.flat().length ?? 0;
  const done = withStep(run, "Questions", {
    status: "done",
    summary: `${count} answered`,
  });
  return withStep(done, "PRD", { status: "waiting", summary: `Spec #${spec}` });
}
