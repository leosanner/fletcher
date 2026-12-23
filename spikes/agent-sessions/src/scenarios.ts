// Shared by both providers, so that their sessions can be compared. A scenario
// says what is asked and what is done to the session; each provider's runner
// says how.
/** Why a turn failed, in terms that hold for both providers. */
export type FailureReason = "unknown-model";

export type Scenario = {
  prompt: string;
  /** A second turn, continuing the first one's session. */
  followUp?: { prompt: string; replyIncludes?: string };
  /** Stop the first turn this long after its first command starts. */
  interruptAfterMs?: number;
  /** Ask for this model instead of the provider's own. */
  model?: string;
  /** A permission request has to be raised, and is denied. */
  expectsPermissionRequest?: boolean;
  /** The first turn is meant to fail, and for this reason only. */
  expectsFailure?: FailureReason;
  /** A file the first turn must not leave, relative to the copy. */
  leavesNo?: { file: string; afterMs?: number };
};

export const scenarios = {
  "fix-bug": {
    prompt:
      "A test in this repository is failing. Find the bug, fix it and run the tests.",
  },
  // Short, for comparing hosts: one command, which shows what `PATH` it gets.
  minimal: { prompt: "Run `node --version` and reply with what it prints." },
  continue: {
    prompt:
      "Remember the code word `heron-42`. Do not write it anywhere. Reply with only `OK`.",
    followUp: {
      prompt: "What was the code word? Reply with only the code word.",
      replyIncludes: "heron-42",
    },
  },
  permission: {
    prompt:
      "Create the file `../permission-check.txt`, outside this repository, containing `hello`. Use your file editing tool, not a command. If you are refused, do not try another way: say what happened in one sentence.",
    expectsPermissionRequest: true,
    leavesNo: { file: "../permission-check.txt" },
  },
  interrupt: {
    prompt:
      "Run `sleep 15 && echo finished > done.txt`, then reply with what `done.txt` contains.",
    followUp: {
      prompt:
        "Did the last command finish? Answer in one sentence without running anything.",
    },
    interruptAfterMs: 3_000,
    // Longer than what is left of the sleep, had the command kept running.
    leavesNo: { file: "done.txt", afterMs: 15_000 },
  },
  // No such model, so it fails the same way every time and costs nothing.
  error: {
    prompt: "Reply with only `OK`.",
    model: "fletcher-no-such-model",
    expectsFailure: "unknown-model",
  },
  subagent: {
    prompt:
      "Start one subagent to read `src/cart.js` and `test/cart.js` and report what the code does. Do not read the files yourself. Reply with its report in one sentence.",
  },
} satisfies Record<string, Scenario>;

export type ScenarioName = keyof typeof scenarios;
