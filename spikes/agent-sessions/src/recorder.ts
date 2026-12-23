import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spikeDir } from "./paths.ts";
import type { Recorder } from "./session.ts";

// Unredacted: git-ignored, and never to be committed.
const rawDir = join(spikeDir, "raw");

export type RecordingInfo = {
  provider: string;
  scenario: string;
  model: string;
  sdkVersion: string;
  /** The agent's own version, where its events do not report it. */
  cliVersion?: string;
};

/**
 * Starts the recording of one provider and scenario, replacing an earlier one.
 * Each event is written as it arrives, so an interrupted run keeps its events.
 * Electron's recordings are kept apart from Node's, to be compared with them.
 */
export function startRecording(info: RecordingInfo) {
  const dir = join(rawDir, info.provider);
  mkdirSync(dir, { recursive: true });
  const name = process.versions.electron
    ? `${info.scenario}.electron`
    : info.scenario;
  const path = join(dir, `${name}.jsonl`);
  writeFileSync(path, "");
  writeFileSync(
    join(dir, `${name}.meta.json`),
    `${JSON.stringify(
      {
        ...info,
        // What ran the SDK. `electron` is left out under plain Node.
        node: process.versions.node,
        electron: process.versions.electron,
        startedAt: new Date().toISOString(),
      },
      null,
      2,
    )}\n`,
  );

  function append(entry: { event: unknown } | { host: unknown }) {
    const line = { receivedAt: new Date().toISOString(), ...entry };
    appendFileSync(path, `${JSON.stringify(line)}\n`);
  }

  return {
    path,
    event: (event) => append({ event }),
    note: (host) => append({ host }),
  } satisfies Recorder & { path: string };
}
