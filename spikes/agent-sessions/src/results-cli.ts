import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { arch, homedir, hostname, platform, release, userInfo } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fields } from "./json.ts";
import { spikeDir } from "./paths.ts";
import type { Machine } from "./redact.ts";
import { buildResults } from "./results.ts";

// `pnpm spike:results`: turns `raw/` into the redacted results and the list to
// review. No session is run.

const rawDir = join(spikeDir, "raw");
const repoDir = resolve(spikeDir, "../..");
// Nothing written here is committed until the developer has approved it.
const outDir = join(repoDir, "docs/research/agent-sessions");
// Not for publishing, so it stays with the unredacted output.
const reviewPath = join(rawDir, "review.md");

function gitConfig(name: string) {
  try {
    return execFileSync("git", ["config", "--get-all", name], {
      cwd: repoDir,
      encoding: "utf8",
    })
      .split("\n")
      .filter(Boolean);
  } catch {
    return [];
  }
}

/** The signed-in Claude account, whose details only serve to be replaced. */
function claudeAccount() {
  const configDir = process.env.CLAUDE_CONFIG_DIR || homedir();
  try {
    const config = readFileSync(join(configDir, ".claude.json"), "utf8");
    return fields(JSON.parse(config).oauthAccount);
  } catch {
    console.warn(
      "No Claude account details were found, so only their format is matched.",
    );
    return {};
  }
}

const strings = (...values: unknown[]) =>
  values.filter(
    (value): value is string => typeof value === "string" && !!value,
  );

const account = claudeAccount();
const machine: Machine = {
  homeDir: homedir(),
  repoDir,
  username: userInfo().username,
  hostname: hostname(),
  names: [...gitConfig("user.name"), ...strings(account.displayName)],
  emails: [...gitConfig("user.email"), ...strings(account.emailAddress)],
  accountIds: strings(
    account.accountUuid,
    account.organizationUuid,
    account.organizationName,
  ),
  env: process.env,
  os: { platform: platform(), release: release(), arch: arch() },
};

const files = readdirSync(rawDir, { recursive: true, encoding: "utf8" })
  .filter((path) => path.endsWith(".jsonl") || path.endsWith(".meta.json"))
  .map((path) => ({
    path,
    content: readFileSync(join(rawDir, path), "utf8"),
  }));

const reportPath = join(outDir, "report.json");
// What was judged by hand is read back. A report that cannot be read, or whose
// citations no longer hold, stops the run before anything is replaced.
const previous = existsSync(reportPath)
  ? JSON.parse(readFileSync(reportPath, "utf8"))
  : undefined;

const { recordings, report, review } = buildResults(files, machine, previous);

// An earlier run's recordings must not outlive their raw output.
rmSync(join(outDir, "recordings"), { recursive: true, force: true });
for (const { path, content } of recordings) {
  mkdirSync(dirname(join(outDir, path)), { recursive: true });
  writeFileSync(join(outDir, path), content);
}
writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
writeFileSync(reviewPath, review);

console.log(review);
console.log(`Recordings and report written to ${outDir}`);
console.log(`This list is in ${reviewPath}`);
console.log("Commit none of it before it is approved.");
