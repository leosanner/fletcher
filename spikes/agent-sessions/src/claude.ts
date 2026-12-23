import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  type AccountInfo,
  type Options,
  query,
  type SDKUserMessage,
} from "@anthropic-ai/claude-agent-sdk";
import { subscriptionEnv } from "./env.ts";
import { SessionRefused } from "./session.ts";

export const claudeModel = "claude-sonnet-5-6";

export const claudeSdkVersion: string = JSON.parse(
  readFileSync(
    join(
      dirname(
        fileURLToPath(import.meta.resolve("@anthropic-ai/claude-agent-sdk")),
      ),
      "package.json",
    ),
    "utf8",
  ),
).version;

function options(cwd: string): Options {
  return {
    cwd,
    model: claudeModel,
    env: {
      ...subscriptionEnv(),
      // Reading the home directory is denied, so git could not read it anyway.
      GIT_CONFIG_GLOBAL: "/dev/null",
      CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1",
      ENABLE_CLAUDEAI_MCP_SERVERS: "false",
    },
    // Claude Code's own behaviour, without the developer's settings.
    systemPrompt: { type: "preset", preset: "claude_code" },
    settingSources: [],
    strictMcpConfig: true,
    skills: [],
    // These reach past the directory: other sessions, schedules, the account.
    disallowedTools: [
      "CronCreate",
      "CronDelete",
      "CronList",
      "ListAgents",
      "PushNotification",
      "RemoteTrigger",
      "SavePlugin",
      "ScheduleWakeup",
      "SendMessage",
      "SendToProject",
      "SendToProjectContext",
      "WebFetch",
      "WebSearch",
    ],
    includePartialMessages: true,
    // Edits inside `cwd` and sandboxed commands run; whatever would ask the
    // developer is denied.
    permissionMode: "acceptEdits",
    canUseTool: async () => ({
      behavior: "deny",
      message: "Only work inside the current directory.",
    }),
    sandbox: {
      enabled: true,
      failIfUnavailable: true,
      autoAllowBashIfSandboxed: true,
      allowUnsandboxedCommands: false,
      filesystem: { denyRead: [homedir()], allowRead: [cwd] },
    },
    maxTurns: 20,
  };
}

/** Runs one session in `cwd`, handing over every event as it arrives. */
export async function runClaude(
  prompt: string,
  cwd: string,
  record: (event: unknown) => void,
): Promise<{ succeeded: boolean }> {
  // The prompt is held back until the login has been checked.
  const loginChecked = Promise.withResolvers<void>();
  let accepted = false;
  let refusal: string | undefined;
  async function* input(): AsyncGenerator<SDKUserMessage> {
    await loginChecked.promise;
    if (accepted) {
      yield {
        type: "user",
        message: { role: "user", content: prompt },
        parent_tool_use_id: null,
      };
    }
  }

  const session = query({ prompt: input(), options: options(cwd) });
  session.accountInfo().then(
    (account) => {
      refusal = loginProblem(account);
      accepted = !refusal;
      loginChecked.resolve();
    },
    (error) => {
      refusal = `the login could not be checked (${error.message})`;
      loginChecked.resolve();
    },
  );

  let succeeded = false;
  try {
    for await (const event of session) {
      record(event);
      if (event.type === "assistant" && event.error) {
        if (
          event.error === "authentication_failed" ||
          event.error === "oauth_org_not_allowed" ||
          event.error === "billing_error" ||
          event.error === "model_not_found"
        ) {
          refusal = `Claude reported ${event.error}`;
          break;
        }
      }
      if (event.type === "system" && event.subtype === "init") {
        if (event.model !== claudeModel) {
          refusal = `the session started on ${event.model}, not ${claudeModel}`;
          break;
        }
      }
      if (event.type === "result") {
        succeeded = event.subtype === "success" && !event.is_error;
        // One prompt per session: waiting for more would never end.
        break;
      }
    }
  } catch (error) {
    // A failed login can end the stream instead of reporting on it.
    if (accepted && !refusal) throw error;
    refusal ??= `Claude did not start (${(error as Error).message})`;
  }
  if (!accepted) refusal ??= "the session ended before the login was checked";

  if (refusal) throw new SessionRefused(refusal);
  return { succeeded };
}

// Account details are only inspected here, never printed or recorded.
function loginProblem(account: AccountInfo): string | undefined {
  if (account.apiProvider !== "firstParty") {
    return "the session is not using Anthropic's own service";
  }
  if (account.apiKeySource && account.apiKeySource !== "none") {
    return "the session would use an API key";
  }
  if (!account.subscriptionType) {
    return "no subscription login was found";
  }
}
