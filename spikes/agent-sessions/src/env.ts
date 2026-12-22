// API keys and tokens, anything that redirects the provider elsewhere, and the
// variables a surrounding Claude Code session would hand down.
const removed =
  /(_API_KEY|_AUTH_TOKEN|_BEARER_TOKEN\w*)$|^(ANTHROPIC_|OPENAI_|CLAUDE_CODE_|CLAUDECODE$|CLAUDE_EFFORT$|CLAUDE_PID$)/;

/** The environment a session may see: the subscription login is all it has. */
export function subscriptionEnv(
  env: NodeJS.ProcessEnv = process.env,
): NodeJS.ProcessEnv {
  return Object.fromEntries(
    Object.entries(env).filter(([name]) => !removed.test(name)),
  );
}
