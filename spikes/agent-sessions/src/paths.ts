import { existsSync } from "node:fs";
import { dirname, join } from "node:path";

// Found by looking upwards: the Electron build runs from `out/main/`, not `src/`.
let dir = import.meta.dirname;
while (!existsSync(join(dir, "sample-repo"))) {
  if (dir === dirname(dir))
    throw new Error("The spike's folder was not found.");
  dir = dirname(dir);
}

export const spikeDir = dir;
