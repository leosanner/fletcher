import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { asNode } from "./env.ts";
import { spikeDir } from "./paths.ts";

const sample = join(spikeDir, "sample-repo");

/** A new repository outside this one, holding the sample with its failing test. */
export function freshSampleCopy(): string {
  const copy = realpathSync(mkdtempSync(join(tmpdir(), "fletcher-sample-")));
  cpSync(sample, copy, { recursive: true });
  git(copy, "init", "--quiet");
  git(copy, "add", ".");
  git(copy, "commit", "--quiet", "--no-verify", "--message", "sample");

  const test = spawnSync(process.execPath, ["--test"], {
    cwd: copy,
    env: { ...process.env, ...asNode },
  });
  if (test.status !== 1) {
    throw new Error("The sample repository's test must fail before a session.");
  }
  return copy;
}

function git(cwd: string, ...args: string[]) {
  const identity = [
    ["user.name", "Sample"],
    ["user.email", "sample@example.invalid"],
    ["commit.gpgsign", "false"],
  ].flatMap(([key, value]) => ["-c", `${key}=${value}`]);
  const result = spawnSync("git", [...identity, ...args], { cwd });
  if (result.status !== 0) {
    throw new Error(`git ${args[0]} failed: ${result.stderr}`);
  }
}
