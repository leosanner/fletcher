import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import { createRequire } from "node:module";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  Codex,
  type CodexOptions,
  type ThreadOptions,
} from "@openai/codex-sdk";
import { subscriptionEnv } from "./env.ts";
import { SessionRefused } from "./session.ts";

export const codexModel = "gpt-6.2-sol";

const sdkEntry = import.meta.resolve("@openai/codex-sdk");

export const codexSdkVersion: string = JSON.parse(
  readFileSync(new URL("../package.json", sdkEntry), "utf8"),
).version;

// The binary the SDK runs, which is not the installed `codex`.
const codexBin = join(
  dirname(createRequire(sdkEntry).resolve("@openai/codex/package.json")),
  "bin",
  "codex.js",
);

function codex(args: string[], env?: NodeJS.ProcessEnv) {
  const result = spawnSync(process.execPath, [codexBin, ...args], {
    env,
    encoding: "utf8",
  });
  if (result.error) throw result.error;
  return result;
}

export const codexCliVersion = codex(["--version"])
  .stdout.trim()
  .replace("codex-cli ", "");

// The files that hold the subscription login.
const loginFiles = ["auth.json", "auth.lock"];

/**
 * An empty home for one session, so that none of the developer's settings,
 * instructions, skills or shell profile are found. The login is linked in, and
 * a refreshed token is written through the link.
 */
function sessionHome() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "fletcher-codex-")));
  const home = join(root, "home");
  const codexHome = join(root, "codex");
  mkdirSync(home);
  mkdirSync(codexHome);
  const login = process.env.CODEX_HOME || join(homedir(), ".codex");
  for (const file of loginFiles) {
    symlinkSync(join(login, file), join(codexHome, file));
  }

  return {
    codexHome,
    env: {
      ...subscriptionEnv(),
      HOME: home,
      ZDOTDIR: home,
      CODEX_HOME: codexHome,
      GIT_CONFIG_GLOBAL: "/dev/null",
    } as Record<string, string>,
    // The rest stays, holding the saved session.
    unlinkLogin() {
      for (const file of loginFiles) {
        rmSync(join(codexHome, file), { force: true });
      }
    },
  };
}

function options(env: Record<string, string>): CodexOptions {
  return {
    env,
    config: {
      // These reach past the directory: the account's apps, the desktop.
      features: {
        apps: false,
        browser_use: false,
        browser_use_external: false,
        computer_use: false,
        image_generation: false,
        in_app_browser: false,
        plugins: false,
        remote_plugin: false,
      },
    },
    // A permission profile, because `sandboxMode` cannot deny reads and lets
    // temporary directories be written. Passing `sandboxMode` would replace it.
    configOverrides: [
      'default_permissions="spike"',
      'permissions.spike.extends=":workspace"',
      `permissions.spike.filesystem={${JSON.stringify(homedir())}="deny", ":slash_tmp"="read", ":tmpdir"="read"}`,
      "permissions.spike.network.enabled=false",
    ],
  };
}

function threadOptions(cwd: string): ThreadOptions {
  return {
    model: codexModel,
    workingDirectory: cwd,
    // Whatever would ask the developer fails instead.
    approvalPolicy: "never",
    webSearchMode: "disabled",
  };
}

/** Runs one session in `cwd`, handing over every event as it arrives. */
export async function runCodex(
  prompt: string,
  cwd: string,
  record: (event: unknown) => void,
): Promise<{ succeeded: boolean }> {
  const home = sessionHome();
  try {
    // The prompt is sent only once the login has been checked.
    checkLogin(home.env);
    const thread = new Codex(options(home.env)).startThread(threadOptions(cwd));

    let worked = false;
    let succeeded = false;
    try {
      const { events } = await thread.runStreamed(prompt);
      for await (const event of events) {
        record(event);
        if (event.type === "item.completed" && event.item.type !== "error") {
          worked = true;
        }
        if (event.type === "turn.completed") succeeded = true;
        if (event.type === "turn.failed") {
          // Login, model and usage limit failures come before any work.
          if (!worked) throw new SessionRefused(event.error.message);
          break;
        }
      }
    } catch (error) {
      if (worked || error instanceof SessionRefused) throw error;
      throw new SessionRefused(
        `Codex did not start (${(error as Error).message})`,
      );
    }

    checkModel(home.codexHome);
    return { succeeded };
  } finally {
    home.unlinkLogin();
  }
}

// The status can name a masked API key, so it is only compared, never printed.
function checkLogin(env: NodeJS.ProcessEnv) {
  const { status, stderr } = codex(["login", "status"], env);
  if (status !== 0 || !stderr.split("\n").includes("Logged in using ChatGPT")) {
    throw new SessionRefused("no subscription login was found");
  }
}

// Codex's events do not name the model, but its saved session does.
function checkModel(codexHome: string) {
  const sessions = join(codexHome, "sessions");
  const used = readdirSync(sessions, { recursive: true, encoding: "utf8" })
    .filter((path) => path.endsWith(".jsonl"))
    .flatMap((path) =>
      readFileSync(join(sessions, path), "utf8").trim().split("\n"),
    )
    .map((line) => JSON.parse(line))
    .filter((line) => line.type === "turn_context")
    .map((line) => line.payload.model);

  if (used.length === 0 || used.some((model) => model !== codexModel)) {
    throw new SessionRefused(
      `the session ran on ${used.join(", ") || "an unknown model"}, not ${codexModel}`,
    );
  }
}
