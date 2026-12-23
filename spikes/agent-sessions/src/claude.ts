import { homedir } from "node:os";
import {
  type AccountInfo,
  type CanUseTool,
  type Options,
  type Query,
  query,
  type SDKMessage,
  type SDKUserMessage,
} from "@anthropic-ai/claude-agent-sdk";
import { subscriptionEnv } from "./env.ts";
import type { FailureReason } from "./scenarios.ts";
import {
  packageVersion,
  type Recorder,
  type RunTurn,
  SessionRefused,
  type Turn,
} from "./session.ts";

export const claudeModel = "claude-sonnet-5-6";

export const claudeSdkVersion = packageVersion(
  import.meta.resolve("@anthropic-ai/claude-agent-sdk"),
);

function options(cwd: string, turn: Turn, canUseTool: CanUseTool): Options {
  return {
    cwd,
    model: turn.model ?? claudeModel,
    resume: turn.resume,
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
    // What a subagent says and does, not only that it is working.
    forwardSubagentText: true,
    // Edits inside `cwd` and sandboxed commands run; whatever would ask the
    // developer is denied.
    permissionMode: "acceptEdits",
    canUseTool,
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

// Well beyond any scenario, so that a session that never ends is stopped.
const timeoutMs = 180_000;

export const runClaude: RunTurn = async (turn, cwd, recorder) => {
  const model = turn.model ?? claudeModel;
  // The prompt is held back until the login has been checked.
  const loginChecked = Promise.withResolvers<void>();
  // The input stays open until the turn is over, so that it can be interrupted.
  const finished = Promise.withResolvers<void>();
  let accepted = false;
  let refusal: string | undefined;
  async function* input(): AsyncGenerator<SDKUserMessage> {
    await loginChecked.promise;
    if (accepted) {
      yield {
        type: "user",
        message: { role: "user", content: turn.prompt },
        parent_tool_use_id: null,
      };
      await finished.promise;
    }
  }

  let permissionRequests = 0;
  const abortController = new AbortController();
  const session = query({
    prompt: input(),
    options: {
      ...options(
        cwd,
        turn,
        denyAndRecord(recorder, () => permissionRequests++),
      ),
      abortController,
    },
  });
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

  const timeout = setTimeout(() => {
    recorder.note({ type: "timeout", afterMs: timeoutMs });
    abortController.abort();
  }, timeoutMs);
  const interruption = interrupter(session, turn.interruptAfterMs, recorder);

  // A subagent or a command still running can bring a further result.
  const tasks = new Set<string>();
  let succeeded: boolean | undefined;
  let sessionId: string | undefined;
  let failure: FailureReason | undefined;
  let reply: string | undefined;
  try {
    for await (const event of session) {
      recorder.event(event);
      if (event.type === "assistant" && event.error === "model_not_found") {
        failure = "unknown-model";
      }
      if (event.type === "assistant" && event.error) {
        if (
          event.error === "authentication_failed" ||
          event.error === "oauth_org_not_allowed" ||
          event.error === "billing_error" ||
          (event.error === "model_not_found" &&
            turn.expectsFailure !== "unknown-model")
        ) {
          refusal = `Claude reported ${event.error}`;
          break;
        }
      }
      if (event.type === "system") {
        if (event.subtype === "init") {
          sessionId = event.session_id;
          if (event.model !== model) {
            refusal = `the session started on ${event.model}, not ${model}`;
            break;
          }
        }
        if (event.subtype === "task_started") tasks.add(event.task_id);
        if (event.subtype === "task_notification") tasks.delete(event.task_id);
      }
      if (requestsCommand(event)) interruption.start();
      if (event.type === "result") {
        succeeded = event.subtype === "success" && !event.is_error;
        if (event.subtype === "success") reply = event.result;
        if (tasks.size === 0 || !succeeded) finished.resolve();
      }
    }
  } catch (error) {
    // A failed login can end the stream instead of reporting on it.
    if (!accepted || refusal) {
      refusal ??= `Claude did not start (${(error as Error).message})`;
    } else {
      // After a result, or for the failure that was asked for, this is part of
      // how it is reported.
      const expected = failure && failure === turn.expectsFailure;
      if (succeeded === undefined && !expected) throw error;
      recorder.note({
        type: "stream_error",
        message: (error as Error).message,
      });
    }
  } finally {
    clearTimeout(timeout);
    interruption.cancel();
    finished.resolve();
  }
  if (!accepted) refusal ??= "the session ended before the login was checked";
  if (turn.expectsFailure === "unknown-model" && succeeded) {
    refusal ??= `a session asking for ${turn.model} succeeded`;
  }

  if (refusal) throw new SessionRefused(refusal);
  return {
    succeeded: succeeded ?? false,
    failure,
    reply,
    sessionId,
    interrupted: await interruption.accepted(),
    permissionRequests,
  };
};

/** Interrupts the session once, `afterMs` after it is started. */
function interrupter(
  session: Query,
  afterMs: number | undefined,
  recorder: Recorder,
) {
  let timer: NodeJS.Timeout | undefined;
  let sent = Promise.resolve(false);
  async function interrupt() {
    recorder.note({ type: "interrupt_sent" });
    try {
      const receipt = await session.interrupt();
      recorder.note({ type: "interrupt_returned", receipt });
      return true;
    } catch (error) {
      const { message } = error as Error;
      recorder.note({ type: "interrupt_failed", message });
      return false;
    }
  }
  return {
    start() {
      if (afterMs === undefined || timer) return;
      timer = setTimeout(() => {
        sent = interrupt();
      }, afterMs);
    },
    cancel: () => clearTimeout(timer),
    /** Whether an interrupt was sent and the session took it. */
    accepted: () => sent,
  };
}

// The request reaches the spike through this callback, not the event stream.
function denyAndRecord(recorder: Recorder, count: () => void): CanUseTool {
  return async (toolName, input, { signal, ...request }) => {
    const answer = {
      behavior: "deny" as const,
      message: "Only work inside the current directory.",
    };
    count();
    recorder.note({
      type: "permission_request",
      toolName,
      input,
      ...request,
      answer,
    });
    return answer;
  };
}

/** Whether the session itself, not a subagent, asks to run a command. */
function requestsCommand(event: SDKMessage): boolean {
  return (
    event.type === "assistant" &&
    event.parent_tool_use_id === null &&
    event.message.content.some(
      (block) => block.type === "tool_use" && block.name === "Bash",
    )
  );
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
