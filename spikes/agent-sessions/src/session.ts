import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// What every provider's runner shares.

/** Runs one session in `cwd`, handing over every event as it arrives. */
export type RunSession = (
  prompt: string,
  cwd: string,
  record: (event: unknown) => void,
) => Promise<{ succeeded: boolean }>;

export type Provider = {
  model: string;
  sdkVersion: string;
  /** The agent's own version, where its events do not report it. */
  cliVersion?: string;
  run: RunSession;
};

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
