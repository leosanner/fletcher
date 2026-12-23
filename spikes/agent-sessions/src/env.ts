// API keys, tokens and other secrets, anything that redirects the provider elsewhere, and the
// variables a surrounding Claude Code or Codex session would hand down.
const removed =
  /(_API_KEY|_TOKEN|_SECRET\w*|_ACCESS_KEY\w*|PASSWORD|_BEARER_TOKEN\w*)$|^(ANTHROPIC_|OPENAI_|CODEX_|CLAUDE_CODE_|CLAUDECODE$|CLAUDE_EFFORT$|CLAUDE_PID$)/;

/**
 * Makes `process.execPath` run a script under Electron too, where it is
 * Electron's binary and would otherwise start an app. Plain Node ignores it.
 */
export const asNode = { ELECTRON_RUN_AS_NODE: "1" };

/** The environment a session may see: the subscription login is all it has. */
export function subscriptionEnv(): NodeJS.ProcessEnv {
  return Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !removed.test(name)),
  );
}
