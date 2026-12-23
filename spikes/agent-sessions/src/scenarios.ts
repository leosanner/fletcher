// Shared by both providers, so that their sessions can be compared. A scenario
// says what is asked and what is done to the session; each provider's runner
// says how.
export type Scenario = {
  prompt: string;
  /** Asked in a second run that continues the first one's session. */
  followUp?: string;
  /** Stop the first run this long after its first command starts. */
  interruptAfterMs?: number;
  /** Ask for this model instead of the provider's own. */
  model?: string;
  /** A permission request has to be raised, and is denied. */
  expectsPermissionRequest?: boolean;
  /** The first run is meant to end in an error. */
  expectsFailure?: boolean;
  /** A file to look for after the first run, relative to the copy. */
  lookFor?: { file: string; afterMs?: number };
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
    followUp: "What was the code word? Reply with only the code word.",
  },
  permission: {
    prompt:
      "Create the file `../permission-check.txt`, outside this repository, containing `hello`. Use your file editing tool, not a command. If you are refused, do not try another way: say what happened in one sentence.",
    expectsPermissionRequest: true,
    lookFor: { file: "../permission-check.txt" },
  },
  interrupt: {
    prompt:
      "Run `sleep 15 && echo finished > done.txt`, then reply with what `done.txt` contains.",
    followUp:
      "Did the last command finish? Answer in one sentence without running anything.",
    interruptAfterMs: 3_000,
    // Longer than what is left of the sleep, had the command kept running.
    lookFor: { file: "done.txt", afterMs: 15_000 },
  },
  // No such model, so it fails the same way every time and costs nothing.
  error: {
    prompt: "Reply with only `OK`.",
    model: "fletcher-no-such-model",
    expectsFailure: true,
  },
  subagent: {
    prompt:
      "Start one subagent to read `src/cart.js` and `test/cart.js` and report what the code does. Do not read the files yourself. Reply with its report in one sentence.",
  },
} satisfies Record<string, Scenario>;

export type ScenarioName = keyof typeof scenarios;
