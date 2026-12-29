import { answerText, type QuestionRounds, type Round } from "@fletcher/core";
import { useId, useRef } from "react";
import { flushSync } from "react-dom";
import { useAppStore } from "../../store";
import { Button } from "../Button";
import { StatusMark } from "../StatusMark";

/** The round that waits to be sent, and beside it the rounds sent before. */
export function Questions({
  runId,
  questions,
}: {
  runId: string;
  questions: QuestionRounds;
}) {
  const { answered, open } = questions;
  // Collapsed, there is no room for the two side by side.
  const expanded = useAppStore((state) => state.detailsExpanded);

  return (
    <div
      className={
        // Sent rounds step aside for the one to answer, the latest on top.
        expanded && open && answered.length > 0
          ? "grid grid-cols-[minmax(0,620px)_minmax(200px,1fr)] items-start gap-12"
          : "flex max-w-155 flex-col gap-8"
      }
    >
      {open && (
        <OpenRound runId={runId} number={answered.length + 1} round={open} />
      )}
      {answered.length > 0 && (
        <div className="flex flex-col gap-8">
          {answered
            .map((round, index) => (
              <AnsweredRound
                key={round[0].number}
                number={index + 1}
                round={round}
              />
            ))
            .reverse()}
        </div>
      )}
    </div>
  );
}

function OpenRound({
  runId,
  number,
  round,
}: {
  runId: string;
  number: number;
  round: Round;
}) {
  const send = useAppStore((state) => state.sendRound);
  const done = round.filter((one) => answerText(one) !== undefined).length;

  return (
    <section className="flex min-w-0 flex-col">
      <h3 className="flex items-center gap-2 pb-2 text-label">
        <StatusMark status="waiting" />
        Round {number}
      </h3>
      <ol aria-label={`Round ${number}`}>
        {round.map((question) => (
          <OpenQuestion
            key={question.number}
            runId={runId}
            question={question}
          />
        ))}
      </ol>
      <div className="flex items-center justify-between gap-3 border-border-hairline border-t pt-4">
        <span className="font-mono text-mono-small text-text-muted">
          {done} of {round.length} answered
        </span>
        <Button variant="filled" onClick={() => send(runId)}>
          Accept the rest and send
        </Button>
      </div>
    </section>
  );
}

function OpenQuestion({
  runId,
  question,
}: {
  runId: string;
  question: Round[number];
}) {
  const answer = useAppStore((state) => state.answer);
  const field = useRef<HTMLInputElement>(null);
  const id = useId();
  const { number, title, context, recommendation } = question;
  const accepted =
    question.answer !== undefined && "accepted" in question.answer;
  const written =
    question.answer && "written" in question.answer
      ? question.answer.written
      : "";
  // A blank field answers nothing.
  const own = !accepted && answerText(question) !== undefined;

  return (
    <li
      aria-labelledby={id}
      className="flex flex-col gap-2 border-border-hairline border-t py-4"
    >
      <h4 id={id} className="flex gap-2.5 text-title">
        <span
          aria-hidden
          className="font-mono text-mono font-normal text-text-muted"
        >
          {number}
        </span>
        {title}
      </h4>
      <p className="text-text-muted">{context}</p>
      <p className="flex gap-2.5">
        <span className="font-mono text-mono text-text-muted">Recommended</span>
        <span className={own ? "text-text-muted" : ""}>{recommendation}</span>
      </p>
      <div className="flex items-center gap-2">
        {!own && (
          <Button
            variant={accepted ? "filled" : "outlined"}
            className={accepted ? "border border-transparent" : ""}
            onClick={() =>
              answer(runId, number, accepted ? undefined : { accepted: true })
            }
          >
            {accepted ? "Accepted" : "Accept"}
          </Button>
        )}
        {accepted ? (
          <Button
            variant="text"
            onClick={() => {
              // The field has to be there to take the focus.
              flushSync(() => answer(runId, number, undefined));
              field.current?.focus();
            }}
          >
            Change
          </Button>
        ) : (
          <input
            ref={field}
            aria-label={`Your answer: ${title}`}
            placeholder="Write your own answer"
            value={written}
            onChange={(event) =>
              answer(runId, number, { written: event.target.value })
            }
            className="min-w-0 flex-1 bg-bg-raised px-3 py-2 placeholder:text-text-muted"
          />
        )}
      </div>
    </li>
  );
}

function AnsweredRound({ number, round }: { number: number; round: Round }) {
  const name = `Round ${number}, answered`;

  return (
    <section className="flex flex-col gap-4">
      <h3 className="text-label">{name}</h3>
      <ol aria-label={name} className="flex flex-col gap-4">
        {round.map((question) => (
          <li key={question.number} className="flex flex-col gap-0.5">
            <span className="text-text-muted">{question.title}</span>
            <span>{answerText(question)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
