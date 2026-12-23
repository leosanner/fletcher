import { type SpawnSyncOptions, spawnSync } from "node:child_process";

/**
 * Runs a Node script or flag with whatever runs the spike. Under Electron
 * `process.execPath` is Electron's binary, which would start an app unless told
 * to behave as Node. Plain Node ignores the variable.
 */
export function spawnNode(
  args: string[],
  options: Omit<SpawnSyncOptions, "encoding"> = {},
) {
  return spawnSync(process.execPath, args, {
    ...options,
    env: { ...(options.env ?? process.env), ELECTRON_RUN_AS_NODE: "1" },
    encoding: "utf8" as const,
  });
}
