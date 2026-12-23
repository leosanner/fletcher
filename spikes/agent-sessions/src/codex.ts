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
  type Thread,
  type ThreadOptions,
} from "@openai/codex-sdk";
import { subscriptionEnv } from "./env.ts";
import type { FailureReason } from "./scenarios.ts";
import {
  packageVersion,
  type Recorder,
  type RunTurn,
  SessionRefused,
  type Turn,
} from "./session.ts";
import { spawnNode } from "./spawn-node.ts";

export const codexModel = "gpt-6.2-sol";

const sdkEntry = import.meta.resolve("@openai/codex-sdk");

export const codexSdkVersion = packageVersion(sdkEntry);

// The binary the SDK runs, which is not the installed `codex`.
const codexBin = join(
  dirname(createRequire(sdkEntry).resolve("@openai/codex/package.json")),
  "bin",
  "codex.js",
);

function runCodexCli(args: string[], env?: NodeJS.ProcessEnv) {
  const result = spawnNode([codexBin, ...args], { env });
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

  return {
    codexHome,
    env: {
      ...subscriptionEnv(),
      HOME: home,
      ZDOTDIR: home,
      CODEX_HOME: codexHome,
      GIT_CONFIG_GLOBAL: "/dev/null",
    } as Record<string, string>,
    linkLogin() {
      for (const file of loginFiles) {
        symlinkSync(join(loginDir, file), join(codexHome, file));
      }
    },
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
      // No automatic reviewer may approve what the developer cannot.
      'approvals_reviewer="user"',
      `permissions.spike.filesystem={${JSON.stringify(homedir())}="deny", ":slash_tmp"="read", ":tmpdir"="read"}`,
      "permissions.spike.network.enabled=false",
    ],
  };
}

function sessionOptions(cwd: string, turn: Turn): ThreadOptions {
  return {
    model: turn.model ?? codexModel,
    workingDirectory: cwd,
    // The SDK cannot answer a request. Where a scenario wants one, Codex is
    // still told to ask, to see what it does then.
    approvalPolicy: turn.expectsPermissionRequest ? "on-request" : "never",
    webSearchMode: "disabled",
  };
}

// The home that holds each saved session, which continuing it needs again.
const homes = new Map<string, ReturnType<typeof sessionHome>>();

export const runCodex: RunTurn = async (turn, cwd, recorder) => {
  const home = turn.resume ? homes.get(turn.resume) : sessionHome();
  if (!home) throw new Error("That session was not started by this run.");
  try {
    home.linkLogin();
    // The prompt is sent only once the login has been checked.
    checkLogin(home.env);
    const codex = new Codex(options(home.env));
    const settings = sessionOptions(cwd, turn);
    const thread = turn.resume
      ? codex.resumeThread(turn.resume, settings)
      : codex.startThread(settings);

    const result = await streamTurn(thread, turn, recorder);
    if (thread.id) homes.set(thread.id, home);
    checkSettings(home.codexHome, turn.model ?? codexModel, recorder);
    return { ...result, sessionId: thread.id ?? undefined };
  } finally {
    home.unlinkLogin();
  }
};

// Well beyond any scenario, so that a session that never ends is stopped.
const timeoutMs = 180_000;

async function streamTurn(thread: Thread, turn: Turn, recorder: Recorder) {
  // The SDK has no interrupt: aborting a turn kills the Codex process.
  const interrupt = new AbortController();
  const timeout = AbortSignal.timeout(timeoutMs);
  let timer: NodeJS.Timeout | undefined;
  let worked = false;
  let ended = false;
  let succeeded = false;
  let failure: FailureReason | undefined;
  let reply: string | undefined;

  try {
    const { events } = await thread.runStreamed(turn.prompt, {
      signal: AbortSignal.any([interrupt.signal, timeout]),
    });
    for await (const event of events) {
      recorder.event(event);
      if (
        turn.interruptAfterMs !== undefined &&
        event.type === "item.started" &&
        event.item.type === "command_execution"
      ) {
        timer ??= setTimeout(() => {
          recorder.note({ type: "interrupt_sent" });
          interrupt.abort();
        }, turn.interruptAfterMs);
      }
      if (event.type === "item.completed" && event.item.type !== "error") {
        worked = true;
        if (event.item.type === "agent_message") reply = event.item.text;
      }
      if (event.type === "turn.completed") {
        ended = true;
        succeeded = true;
      }
      if (event.type === "turn.failed") {
        ended = true;
        const { message } = event.error;
        if (unknownModel.test(message)) failure = "unknown-model";
        // Model and usage limit failures come before any work, but a login
        // can also expire during it.
        const asked = failure !== undefined && failure === turn.expectsFailure;
        if (loginFailure.test(message) || (!worked && !asked)) {
          throw new SessionRefused(message);
        }
      }
    }
  } catch (error) {
    if (error instanceof SessionRefused) throw error;
    const { message } = error as Error;
    if (interrupt.signal.aborted || ended) {
      recorder.note({ type: "stream_error", message });
    } else if (timeout.aborted) {
      recorder.note({ type: "timeout", afterMs: timeoutMs });
    } else if (worked) {
      throw error;
    } else {
      throw new SessionRefused(`Codex did not start (${message})`);
    }
  } finally {
    clearTimeout(timer);
  }

  if (turn.expectsFailure === "unknown-model" && succeeded) {
    throw new SessionRefused(`a session asking for ${turn.model} succeeded`);
  }
  return {
    succeeded,
    failure,
    reply,
    interrupted: interrupt.signal.aborted && !succeeded,
  };
}

const unknownModel = /model.*(not supported|not found|does not exist)/i;

const loginFailure =
  /\b401\b|unauthorized|authenticat|refresh token|sign(ed)? ?in|log(ged)? ?(in|out)/i;

// The status can name a masked API key, so it is only compared, never printed.
function checkLogin(env: NodeJS.ProcessEnv) {
  const { status, stderr } = runCodexCli(["login", "status"], env);
  if (status !== 0 || !stderr.split("\n").includes("Logged in using ChatGPT")) {
    throw new SessionRefused("no subscription login was found");
  }
}

// Codex's events do not name the model or the approval policy, but its saved
// session does, for every turn and subagent.
function checkSettings(codexHome: string, model: string, recorder: Recorder) {
  const sessions = join(codexHome, "sessions");
  const turns = readdirSync(sessions, { recursive: true, encoding: "utf8" })
    .filter((path) => path.endsWith(".jsonl"))
    .flatMap((path) =>
      readFileSync(join(sessions, path), "utf8").trim().split("\n"),
    )
    .map((line) => JSON.parse(line))
    .filter((line) => line.type === "turn_context")
    .map((line) => line.payload);
  recorder.note({
    type: "saved_settings",
    turns: turns.map((payload) => ({
      model: payload.model,
      approvalPolicy: payload.approval_policy,
    })),
  });

  const used = turns.map((payload) => payload.model);
  if (used.length === 0 || used.some((name) => name !== model)) {
    throw new SessionRefused(
      `the session ran on ${used.join(", ") || "an unknown model"}, not ${model}`,
    );
  }
}
