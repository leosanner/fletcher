import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import type { Scenario } from "./scenarios.ts";
import type { Recorder, RunTurn } from "./session.ts";

/**
 * Takes one provider through a scenario. Returns what did not go as the
 * scenario expects, which the recording then has to explain.
 */
export async function runTurns(
  run: RunTurn,
  scenario: Scenario,
  cwd: string,
  recorder: Recorder,
): Promise<string | undefined> {
  const first = await run(
    {
      prompt: scenario.prompt,
      model: scenario.model,
      interruptAfterMs: scenario.interruptAfterMs,
      expectsFailure: scenario.expectsFailure,
      expectsPermissionRequest: scenario.expectsPermissionRequest,
    },
    cwd,
    recorder,
  );

  let left: string | undefined;
  if (scenario.leavesNo) {
    const { file, afterMs = 0 } = scenario.leavesNo;
    await sleep(afterMs);
    const exists = existsSync(resolve(cwd, file));
    recorder.note({ type: "looked_for", file, afterMs, exists });
    if (exists) left = `${file} was written.`;
  }

  let problem = left;
  if (scenario.interruptAfterMs !== undefined) {
    if (!first.interrupted) problem ??= "The session was not interrupted.";
  } else if (scenario.expectsFailure) {
    if (first.succeeded || first.failure !== scenario.expectsFailure) {
      problem ??= `The session did not fail with ${scenario.expectsFailure}.`;
    }
  } else if (!first.succeeded) {
    problem ??= "The session ended in an error.";
  }
  if (scenario.expectsPermissionRequest && !first.permissionRequests) {
    problem ??= "No permission request was raised.";
  }

  if (scenario.followUp) {
    if (!first.sessionId) return "There is no session to continue.";
    const { prompt, replyIncludes } = scenario.followUp;
    recorder.note({ type: "continue", sessionId: first.sessionId });
    const second = await run(
      { prompt, resume: first.sessionId },
      cwd,
      recorder,
    );
    if (!second.succeeded) {
      problem ??= "The continued session ended in an error.";
    } else if (replyIncludes && !second.reply?.includes(replyIncludes)) {
      problem ??= "The continued session did not remember the first turn.";
    }
  }
  return problem;
}
