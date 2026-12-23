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
    },
    cwd,
    recorder,
  );

  if (scenario.lookFor) {
    const { file, afterMs = 0 } = scenario.lookFor;
    await sleep(afterMs);
    const exists = existsSync(resolve(cwd, file));
    recorder.host({ type: "looked_for", file, afterMs, exists });
    console.log(`${file} ${exists ? "exists" : "does not exist"}.`);
  }

  let problem: string | undefined;
  if (scenario.interruptAfterMs !== undefined) {
    if (!first.interrupted) problem = "The session ended before the interrupt.";
  } else if (scenario.expectsFailure) {
    if (first.succeeded) problem = "The session did not fail.";
  } else if (!first.succeeded) {
    problem = "The session ended in an error.";
  }
  if (scenario.expectsPermissionRequest && !first.permissionRequests) {
    problem ??= "No permission request was raised.";
  }

  if (scenario.followUp) {
    if (!first.sessionId) return "There is no session to continue.";
    recorder.host({ type: "continue", sessionId: first.sessionId });
    const second = await run(
      { prompt: scenario.followUp, resume: first.sessionId },
      cwd,
      recorder,
    );
    if (!second.succeeded)
      problem ??= "The continued session ended in an error.";
  }
  return problem;
}
