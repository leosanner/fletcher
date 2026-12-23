import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { FailureReason } from "./scenarios.ts";

// What every provider's runner shares.

/** One prompt, sent to a new session or to an earlier one. */
export type Turn = {
  prompt: string;
  /** The id of the session to continue. */
  resume?: string;
  model?: string;
  interruptAfterMs?: number;
  expectsFailure?: FailureReason;
  expectsPermissionRequest?: boolean;
};

export type Recorder = {
  /** An event in the provider's own format. */
  event: (event: unknown) => void;
  /** Something the spike did or saw, which the provider's events do not hold. */
  note: (entry: { type: string } & Record<string, unknown>) => void;
};

export type TurnResult = {
  succeeded: boolean;
  /** Set when the runner recognises why the turn failed. */
  failure?: FailureReason;
  /** The final answer, where the runner reports it. */
  reply?: string;
  /** What continues this session, where the runner supports it. */
  sessionId?: string;
  interrupted?: boolean;
  permissionRequests?: number;
};

/** Runs one turn in `cwd`, handing over every event as it arrives. */
export type RunTurn = (
  turn: Turn,
  cwd: string,
  recorder: Recorder,
) => Promise<TurnResult>;

export type Provider = {
  model: string;
  sdkVersion: string;
  /** The agent's own version, where its events do not report it. */
  cliVersion?: string;
  run: RunTurn;
};

// Well beyond any scenario, so that a session that never ends is stopped.
export const timeoutMs = 180_000;

/** Why a turn that had to fail, and did not, has to stop the run. */
export function unexpectedSuccess(
  turn: Turn,
  succeeded: boolean | undefined,
): string | undefined {
  if (turn.expectsFailure === "unknown-model" && succeeded) {
    return `a session asking for ${turn.model} succeeded`;
  }
}

/** The session could not use the subscription login or the model asked for. */
export class SessionRefused extends Error {}

/** The version of the package that holds `entry`, a resolved module URL. */
export function packageVersion(entry: string): string {
  let manifest = new URL("package.json", entry);
  while (!existsSync(fileURLToPath(manifest))) {
    manifest = new URL("../package.json", manifest);
  }
  return JSON.parse(readFileSync(manifest, "utf8")).version;
}
