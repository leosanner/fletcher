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
import { asNode, subscriptionEnv } from "./env.ts";
import { packageVersion, type RunSession, SessionRefused } from "./session.ts";

export const codexModel = "gpt-6.2-sol";

const sdkEntry = import.meta.resolve("@openai/codex-sdk");

export const codexSdkVersion = packageVersion(sdkEntry);

// The binary the SDK runs, which is not the installed `codex`.
const codexBin = join(
  dirname(createRequire(sdkEntry).resolve("@openai/codex/package.json")),
  "bin",
  "codex.js",
);

function runCodexCli(args: string[], env: NodeJS.ProcessEnv = process.env) {
  const result = spawnSync(process.execPath, [codexBin, ...args], {
    env: { ...env, ...asNode },
    encoding: "utf8",
  });
  if (result.error) throw result.error;
  return result;
}

export const codexCliVersion = runCodexCli(["--version"])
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
  const loginDir = process.env.CODEX_HOME || join(homedir(), ".codex");
  for (const file of loginFiles) {
    symlinkSync(join(loginDir, file), join(codexHome, file));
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

function sessionOptions(cwd: string): ThreadOptions {
  return {
    model: codexModel,
    workingDirectory: cwd,
    // Whatever would ask the developer fails instead.
    approvalPolicy: "never",
    webSearchMode: "disabled",
  };
}

export const runCodex: RunSession = async (prompt, cwd, record) => {
  const home = sessionHome();
  try {
    // The prompt is sent only once the login has been checked.
    checkLogin(home.env);
    const session = new Codex(options(home.env)).startThread(
      sessionOptions(cwd),
    );

    let worked = false;
    let succeeded = false;
    try {
      const { events } = await session.runStreamed(prompt);
      for await (const event of events) {
        record(event);
        if (event.type === "item.completed" && event.item.type !== "error") {
          worked = true;
        }
        if (event.type === "turn.completed") succeeded = true;
        if (event.type === "turn.failed") {
          // Model and usage limit failures come before any work, but a login
          // can also expire during it.
          const { message } = event.error;
          if (!worked || loginFailure.test(message)) {
            throw new SessionRefused(message);
          }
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
};

const loginFailure =
  /\b401\b|unauthorized|authenticat|refresh token|sign(ed)? ?in|log(ged)? ?(in|out)/i;

// The status can name a masked API key, so it is only compared, never printed.
function checkLogin(env: NodeJS.ProcessEnv) {
  const { status, stderr } = runCodexCli(["login", "status"], env);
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
