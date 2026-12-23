import { describe, expect, it } from "vitest";
import type { Machine } from "./redact.ts";
import { buildResults } from "./results.ts";

// Everything here is made up.
const machine: Machine = {
  homeDir: "/Users/ada",
  repoDir: "/Users/ada/code/fletcher",
  username: "ada",
  hostname: "adas-laptop.local",
  names: ["Ada Lovelace"],
  emails: ["ada@example.org"],
  accountIds: [],
  env: {},
  os: { platform: "darwin", release: "25.0.0", arch: "arm64" },
};

const at = (seconds: number) =>
  new Date(Date.UTC(2030, 0, 1, 0, 0, seconds)).toISOString();

const event = (seconds: number, event: unknown) => ({
  receivedAt: at(seconds),
  event,
});

const recording = (path: string, ...lines: unknown[]) => ({
  path,
  content: lines.map((line) => `${JSON.stringify(line)}\n`).join(""),
});

function redact(...lines: unknown[]) {
  const results = buildResults(
    [recording("claude/fix-bug.jsonl", ...lines)],
    machine,
  );
  const [output] = results.recordings;
  return {
    ...results,
    text: output?.content ?? "",
    lines: (output?.content ?? "")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line)),
  };
}

describe("redaction", () => {
  it("replaces paths in nested fields and command output, and nothing else", () => {
    const { lines } = redact(
      event(0, {
        type: "user",
        n: 1.5,
        none: null,
        nested: [{ cwd: "/Users/ada/code/fletcher/spikes" }],
        output: "-rw-r--r-- ada staff /Users/ada/.zshrc adapter",
      }),
      { receivedAt: at(1), host: { type: "looked_for", file: "/Users/ada/x" } },
    );
    expect(lines).toEqual([
      event(0, {
        type: "user",
        n: 1.5,
        none: null,
        nested: [{ cwd: "<REPO>/spikes" }],
        output: "-rw-r--r-- <USER_1> staff <HOME>/.zshrc adapter",
      }),
      { receivedAt: at(1), host: { type: "looked_for", file: "<HOME>/x" } },
    ]);
  });

  it("replaces temporary folders, mangled paths and other users' homes", () => {
    const { lines } = redact(
      event(0, {
        type: "system",
        a: "/private/var/folders/ab/cd_ef123/T/sample-1/src",
        b: "/var/folders/ab/cd_ef123/T/sample-1",
        c: "/x/projects/-private-var-folders-ab-cd-ef123-T-sample-1/a.json",
        d: "/x/projects/-Users-ada-code-fletcher/a.json",
        e: "/Users/grace/notes",
      }),
    );
    expect(lines[0].event).toEqual({
      type: "system",
      a: "<TMPDIR_1>/sample-1/src",
      b: "<TMPDIR_1>/sample-1",
      c: "/x/projects/-<TMPDIR_1>-sample-1/a.json",
      d: "/x/projects/-<REPO>/a.json",
      e: "/Users/<USER_1>/notes",
    });
  });

  it("replaces another user's name in their path only", () => {
    const { lines } = redact(event(0, { type: "user", cwd: "/home/user/a" }));
    expect(lines[0].event).toEqual({
      type: "user",
      cwd: "/home/<USER_1>/a",
    });
  });

  it("gives the same value the same placeholder across recordings", () => {
    const { recordings } = buildResults(
      [
        recording(
          "claude/a.jsonl",
          event(0, { type: "x", t: "bob@corp.test and eve@corp.test" }),
        ),
        recording(
          "codex/b.jsonl",
          event(0, {
            type: "x",
            t: "eve@corp.test, Bob@corp.test, Ada Lovelace",
          }),
        ),
      ],
      machine,
    );
    expect(recordings.map((r) => JSON.parse(r.content).event.t)).toEqual([
      "<EMAIL_1> and <EMAIL_2>",
      "<EMAIL_2>, <EMAIL_1>, <NAME_1>",
    ]);
  });

  it("replaces account and organisation identifiers wherever they reappear", () => {
    const { lines } = redact(
      event(0, {
        type: "x",
        output: "using acct-made-up-1 and org-AbCdEfGhIjKlMnOpQrStUvWx",
      }),
      event(1, {
        type: "x",
        account_id: "acct-made-up-1",
        organizationUuid: "11111111-2222-3333-4444-555555555555",
        session_id: "99999999-2222-3333-4444-555555555555",
      }),
    );
    expect(lines[0].event.output).toBe("using <ID_1> and <ID_2>");
    expect(lines[1].event).toEqual({
      type: "x",
      account_id: "<ID_1>",
      organizationUuid: "<ID_3>",
      session_id: "99999999-2222-3333-4444-555555555555",
    });
  });

  const secrets = {
    anthropic: `sk-ant-api03-${"a1B2".repeat(8)}`,
    github: `ghp_${"c3D4".repeat(9)}`,
    jwt: `eyJ${"hbGc".repeat(4)}.eyJ${"zdWI".repeat(4)}.${"SflK".repeat(5)}`,
    exported: "plain-made-up-value",
    env: "from-the-environment-123",
    database: "hunter2hunter2",
    header: "abcdef123456abcdef",
    keyed: "keyed-made-up-value",
  };

  it("removes secrets from command output, fields and the environment", () => {
    const results = buildResults(
      [
        recording(
          "claude/fix-bug.jsonl",
          event(0, {
            type: "user",
            stdout: [
              secrets.anthropic,
              secrets.github,
              secrets.jwt,
              `export STRIPE_SECRET_KEY="${secrets.exported}"`,
              `postgres://app:${secrets.database}@db.test/x`,
              `Authorization: Bearer ${secrets.header}`,
              secrets.env,
            ].join("\n"),
            config: { apiKey: secrets.keyed, apiKeySource: "none" },
            usage: { total_tokens: 12 },
          }),
          event(1, { type: "x", again: secrets.exported }),
        ),
      ],
      { ...machine, env: { SOME_API_TOKEN: secrets.env } },
    );
    const everything = JSON.stringify(results);
    for (const secret of Object.values(secrets)) {
      expect(everything).not.toContain(secret);
    }
    const [first, second] = (results.recordings[0]?.content ?? "")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    expect(first?.event.stdout).toContain('export STRIPE_SECRET_KEY="<SECRET_');
    expect(first?.event.stdout).toContain("postgres://app:<SECRET_");
    expect(first?.event.config).toMatchObject({ apiKeySource: "none" });
    expect(first?.event.usage).toEqual({ total_tokens: 12 });
    expect(second?.event.again).toMatch(/^<SECRET_\d+>$/);
  });

  const stdout = (text: string, env: Machine["env"] = {}) =>
    buildResults(
      [recording("claude/a.jsonl", event(0, { type: "x", stdout: text }))],
      { ...machine, env },
    );

  it.each([
    ['{"refresh_token": "made-up-refresh-1"}', "made-up-refresh-1"],
    ['{"id_token":"made-up-identity-1"}', "made-up-identity-1"],
    ["Authorization: Basic dXNlcjptYWRldXA=", "dXNlcjptYWRldXA="],
    ["Cookie: session=made-up-session-1; a=b", "made-up-session-1"],
    ["x-api-key: made-up-header-key-1", "made-up-header-key-1"],
    ["DB_PASSWORD=hunter$2supersecret", "2supersecret"],
    ["API_SECRET='ab(cdEFGH1234'", "cdEFGH1234"],
    ["api_key=made-up-lower-1", "made-up-lower-1"],
    ["token = made-up-spaced-1", "made-up-spaced-1"],
    ["DB_PASSWORD=correcthorsebattery", "correcthorsebattery"],
    ["postgres://u:p4@db.test", ":p4@"],
  ])("removes the secret in %s", (text, secret) => {
    expect(stdout(text).recordings[0]?.content).not.toContain(secret);
  });

  it("removes an encoded form of a secret from the environment", () => {
    const value = "made-up-encoded-secret";
    const encoded = Buffer.from(value).toString("base64").replace(/=+$/, "");
    const { recordings } = stdout(`blob ${encoded}==`, { MY_SECRET: value });
    expect(recordings[0]?.content).not.toContain(encoded);
  });

  it.each([
    "postgres://u:p@ss type",
    'accountId: string; API_TOKEN: string; "type":"string"',
    "const API_KEY: process.env.API_KEY; token = lexer.next(); token: result",
    "MAX_THINKING_TOKENS=128000 and 128000",
  ])("leaves ordinary text alone: %s", (text) => {
    const { recordings } = buildResults(
      [
        recording(
          "claude/a.jsonl",
          event(0, { type: "string", stdout: text, max: 128000 }),
        ),
      ],
      { ...machine, env: { MAX_THINKING_TOKENS: "128000" } },
    );
    const { event: kept } = JSON.parse(recordings[0]?.content ?? "");
    expect(kept).toMatchObject({ type: "string", max: 128000 });
    expect(kept.stdout.replace(/:<SECRET_1>@/, ":p@")).toBe(text);
  });

  it("keeps both of two keys that get the same placeholder", () => {
    const { lines } = redact(
      event(0, { type: "x", "Bob@corp.test": 1, "bob@corp.test": 2 }),
    );
    expect(lines[0].event).toEqual({
      type: "x",
      "<EMAIL_1>": 1,
      "<EMAIL_1> (2)": 2,
    });
  });

  it("finds what starts a piece, right after the text before it", () => {
    const stream = (event_: Record<string, unknown>) =>
      event(0, { type: "stream_event", event: event_ });
    const delta = (text: string) =>
      stream({
        type: "content_block_delta",
        index: 0,
        delta: { type: "text_delta", text },
      });
    const { text, lines } = redact(
      delta("Running it"),
      delta("sk-ant-api03-AAAA1111"),
      delta("BBBB2222CCCC3333"),
      delta(" for"),
      delta("ada now /Us"),
      // A new message: its text does not continue the one before.
      stream({ type: "message_start" }),
      delta("ers/ada"),
    );
    expect(text).not.toContain("AAAA1111");
    expect(text).not.toContain("BBBB2222");
    expect(lines[4].event.event.delta.text).toBe("<USER_1> now /Us");
    expect(lines[6].event.event.delta.text).toBe("ers/<USER_1>");
  });

  it("finds a value split across streamed pieces", () => {
    const delta = (seconds: number, text: string) =>
      event(seconds, {
        type: "stream_event",
        api_message_id: "m1",
        parent_tool_use_id: null,
        event: {
          type: "content_block_delta",
          index: 0,
          delta: { type: "text_delta", text },
        },
      });
    const { lines, text } = redact(
      delta(0, "See /Us"),
      delta(1, "ers/a"),
      delta(2, "da/notes and bo"),
      delta(3, "b@corp.test."),
    );
    expect(lines.map((line) => line.event.event.delta.text)).toEqual([
      "See <HOME>",
      "",
      "/notes and <EMAIL_1>",
      ".",
    ]);
    expect(text).not.toContain("corp.test");
  });
});

describe("account and machine details", () => {
  it("replaces usage levels, reset times and overage, keeping the fields", () => {
    const limits = (utilization: number, resetsAt: number) =>
      event(0, {
        type: "rate_limit_event",
        rate_limit_info: {
          status: "allowed",
          resetsAt,
          rateLimitType: "five_hour",
          overageStatus: "rejected",
          overageDisabledReason: "made_up_reason",
          isUsingOverage: false,
          unifiedWindows: {
            five_hour: { status: "allowed", resetsAt, utilization },
          },
        },
      });
    const { lines, report, review } = redact(limits(0.42, 1900000000));
    expect(lines[0].event).toEqual({
      type: "rate_limit_event",
      rate_limit_info: {
        status: "allowed",
        resetsAt: "<RESET_1>",
        rateLimitType: "five_hour",
        overageStatus: "<OVERAGE_1>",
        overageDisabledReason: "<OVERAGE_2>",
        isUsingOverage: "<OVERAGE_3>",
        unifiedWindows: {
          five_hour: {
            status: "allowed",
            resetsAt: "<RESET_1>",
            utilization: "<USAGE_1>",
          },
        },
      },
    });
    expect(report.redactions).toContainEqual({
      file: "recordings/claude/fix-bug.jsonl",
      replaced: "<RESET_1>",
      kind: "usage limit reset time",
      count: 2,
    });
    expect(review).toContain("<USAGE_1> (subscription usage level) x1");
    expect(review).toContain("rate limit status and window type are kept");
  });

  it("replaces the login's expiry time", () => {
    const { lines, review } = redact(
      event(0, { type: "x", credential_expires_at: "2031-05-06T07:08:09Z" }),
    );
    expect(lines[0].event).toEqual({
      type: "x",
      credential_expires_at: "<EXPIRY_1>",
    });
    expect(review).toContain("<EXPIRY_1> (login expiry time) x1");
  });

  it("replaces thinking signatures, whole or streamed in pieces", () => {
    const stream = (inner: Record<string, unknown>) =>
      event(0, { type: "stream_event", event: inner });
    const piece = (signature: string) =>
      stream({
        type: "content_block_delta",
        index: 0,
        delta: { type: "signature_delta", signature },
      });
    const block = (signature: string) => ({
      type: "thinking",
      thinking: "",
      signature,
    });
    const { lines, text, report } = redact(
      stream({
        type: "content_block_start",
        index: 0,
        content_block: block(""),
      }),
      piece("madeUpFirstHalf+"),
      piece("madeUpSecondHalf=="),
      event(1, {
        type: "assistant",
        message: {
          content: [block("madeUpFirstHalf+madeUpSecondHalf==")],
        },
      }),
      // Not a thinking block's: an ordinary field of that name.
      event(2, { type: "user", tool: { signature: "add(a, b)" } }),
    );
    expect(text).not.toContain("madeUp");
    expect(lines[0].event.event.content_block).toEqual(block(""));
    expect(lines[1].event.event.delta.signature).toBe("<SIGNATURE_1>");
    expect(lines[2].event.event.delta.signature).toBe("");
    expect(lines[3].event.message.content).toEqual([block("<SIGNATURE_1>")]);
    expect(lines[4].event.tool.signature).toBe("add(a, b)");
    expect(report.redactions).toContainEqual({
      file: "recordings/claude/fix-bug.jsonl",
      replaced: "<SIGNATURE_1>",
      kind: "thinking signature",
      count: 2,
    });
  });

  it("replaces process ids in socket paths and the user id in temp paths", () => {
    const { lines, text, review } = redact(
      event(0, {
        type: "system",
        messaging_socket_path: "/tmp/cc-socks/48213.sock",
        output_file: "/private/tmp/claude-707/-sample/tasks/a707.output",
        mangled: "/x/-private-tmp-claude-707-sample/a",
        other: "48213 lines, port 707, sample.sock",
      }),
    );
    expect(lines[0].event).toEqual({
      type: "system",
      messaging_socket_path: "/tmp/cc-socks/<PID_1>.sock",
      output_file: "/private/tmp/claude-<UID_1>/-sample/tasks/a707.output",
      mangled: "/x/-private-tmp-claude-<UID_1>-sample/a",
      other: "48213 lines, port 707, sample.sock",
    });
    expect(text).toContain("<PID_1>");
    expect(review).toContain("<PID_1> (process id) x1");
    expect(review).toContain("<UID_1> (numeric user id) x2");
  });

  it("replaces the local file times of a long listing, and no other date", () => {
    const listing = (a: string, b: string, c: string) =>
      [
        "total 8",
        `drwx------@   6 ada  staff    192 ${a} .`,
        `-rw-r--r--    1 ada  staff    113 ${b} package.json`,
        `-rw-r--r--+   1 ada  staff      9 ${c} old May  4 10:11 notes`,
        "Released Dec 22 21:30, built 12:00",
      ].join("\n");
    const { lines, review } = redact(
      event(0, {
        type: "x",
        output: listing("Dec 22 21:30", "Jan  3 09:05", "Mar  9  2029"),
      }),
    );
    expect(lines[0].event.output).toBe(
      [
        "total 8",
        "drwx------@   6 <USER_1>  staff    192 <TIME_1> .",
        "-rw-r--r--    1 <USER_1>  staff    113 <TIME_2> package.json",
        "-rw-r--r--+   1 <USER_1>  staff      9 <TIME_3> old May  4 10:11 notes",
        "Released Dec 22 21:30, built 12:00",
      ].join("\n"),
    );
    expect(review).toContain("<TIME_1> (local file time) x1");
  });

  it.each([
    ["-rw-r--r-- 1 u staff 1.5K Dec 22 21:30 a", "Dec 22 21:30"],
    ["812 -rw-r--r-- 1 u staff 113 Dec 22 21:30 a", "Dec 22 21:30"],
    ["  7\t-rw-r--r-- 1 u staff 113 Dec 22 21:30 a", "Dec 22 21:30"],
    ["-rw-r--r-- 1 u staff 113 22 Dec 21:30 a", "22 Dec 21:30"],
    ["-rw-r--r-- 1 u staff 113 2030-12-22 21:30 a", "2030-12-22 21:30"],
  ])("replaces the file time in %j", (entry, time) => {
    const { lines } = redact(event(0, { type: "x", output: entry }));
    expect(lines[0].event.output).toBe(entry.replace(time, "<TIME_1>"));
  });

  it.each([
    ["/run/agent/daemon-48213.sock", "/run/agent/daemon-<PID_1>.sock"],
    ["/var/folders/ab/cd_ef123/T/claude-707/x", "<TMPDIR_1>/claude-<UID_1>/x"],
    [
      "/x/-private-var-folders-ab-cd-ef123-T-claude-707-y",
      "/x/-<TMPDIR_1>-claude-<UID_1>-y",
    ],
    [
      "You hit your limit, resets 3:30pm (Europe/Lisbon).",
      "You hit your limit, resets <RESET_1>.",
    ],
    ["usage limit reached|1900000000", "usage limit reached|<RESET_1>"],
    ["git resets 2 files", "git resets 2 files"],
  ])("replaces what %j gives away", (text, expected) => {
    const { lines } = redact(event(0, { type: "x", output: text }));
    expect(lines[0].event.output).toBe(expected);
  });

  it("replaces limit and expiry fields under their other names", () => {
    const { lines } = redact(
      event(0, {
        type: "x",
        rate_limits: {
          primary: { used_percent: 12, resets_at: 1900000000 },
          secondary: { resets_in_seconds: 60, utilization: 0.5 },
        },
        resetsAt: 1900000000,
        credentialExpiresAt: "2031-05-06",
        // Not the account's: a schema, and a machine's load.
        schema: { resetsAt: { type: "number" } },
        cpu: { utilization: 0.5 },
      }),
    );
    expect(lines[0].event).toEqual({
      type: "x",
      rate_limits: {
        primary: { used_percent: "<USAGE_1>", resets_at: "<RESET_1>" },
        secondary: {
          resets_in_seconds: "<RESET_2>",
          utilization: "<USAGE_2>",
        },
      },
      resetsAt: "<RESET_1>",
      credentialExpiresAt: "<EXPIRY_1>",
      schema: { resetsAt: { type: "number" } },
      cpu: { utilization: 0.5 },
    });
  });
});

const meta = (path: string, fields: Record<string, string>) => ({
  path,
  content: JSON.stringify({
    provider: "claude",
    scenario: "fix-bug",
    model: "model-a",
    sdkVersion: "1.0.0",
    node: "26.0.0",
    startedAt: at(0),
    ...fields,
  }),
});

const host = (seconds: number, host: Record<string, unknown>) => ({
  receivedAt: at(seconds),
  host,
});

const modelUsage = (inputTokens: number, outputTokens: number) => ({
  inputTokens,
  outputTokens,
  cacheReadInputTokens: 100,
  cacheCreationInputTokens: 10,
  thinkingTokens: 1,
});

const init = (seconds: number) =>
  event(seconds, {
    type: "system",
    subtype: "init",
    claude_code_version: "9.9.9",
  });

const claudeResult = (seconds: number, fields: Record<string, unknown>) =>
  event(seconds, {
    type: "result",
    subtype: "success",
    is_error: false,
    ...fields,
  });

const codexCompleted = (seconds: number, input: number, output: number) =>
  event(seconds, {
    type: "turn.completed",
    usage: { input_tokens: input, output_tokens: output },
  });

const turnStarted = (seconds: number) =>
  event(seconds, { type: "turn.started" });

function report(...files: { path: string; content: string }[]) {
  return buildResults(files, machine).report;
}

describe("report", () => {
  it("counts events by type and leaves out what the spike noted", () => {
    const [scenario] = report(
      meta("claude/fix-bug.meta.json", {}),
      recording(
        "claude/fix-bug.jsonl",
        init(1),
        event(2, { type: "stream_event", event: { type: "message_start" } }),
        event(3, { type: "stream_event", event: { type: "message_start" } }),
        event(4, { type: "item.completed", item: { type: "reasoning" } }),
        claudeResult(5, {}),
        host(30, { type: "looked_for", file: "a", exists: false }),
      ),
    ).scenarios;
    expect(scenario).toMatchObject({
      provider: "claude",
      scenario: "fix-bug",
      host: "node",
      recording: "recordings/claude/fix-bug.jsonl",
      outcome: "succeeded",
      durationMs: 4000,
      eventCounts: {
        "system/init": 1,
        "stream_event/message_start": 2,
        "item.completed/reasoning": 1,
        "result/success": 1,
      },
    });
  });

  it("adds up Claude's usage over every model and turn", () => {
    const [scenario] = report(
      meta("claude/continue.meta.json", { scenario: "continue" }),
      recording(
        "claude/continue.jsonl",
        init(0),
        claudeResult(2, {
          model_usage_since_last_result: {
            "model-a": modelUsage(1, 2),
            "model-b": modelUsage(3, 4),
          },
          // The session's running total, which is not the turn's own.
          modelUsage: { "model-a": modelUsage(1000, 1000) },
        }),
        host(10, { type: "continue" }),
        init(20),
        claudeResult(23, {
          model_usage_since_last_result: { "model-a": modelUsage(5, 6) },
        }),
      ),
    ).scenarios;
    expect(scenario?.durationMs).toBe(5000);
    expect(scenario?.turns.map((turn) => turn.tokenUsage)).toMatchObject([
      { inputTokens: 4, outputTokens: 6, cacheReadInputTokens: 200 },
      { inputTokens: 5, outputTokens: 6, cacheReadInputTokens: 100 },
    ]);
    expect(scenario?.tokenUsage).toEqual({
      inputTokens: 9,
      outputTokens: 12,
      cacheReadInputTokens: 300,
      cacheCreationInputTokens: 30,
      thinkingTokens: 3,
    });
    expect(scenario?.modelsUsed).toEqual(["model-a", "model-b"]);
  });

  it("takes each Codex turn out of the session's running total", () => {
    const [scenario] = report(
      meta("codex/continue.meta.json", { provider: "codex" }),
      recording(
        "codex/continue.jsonl",
        turnStarted(0),
        codexCompleted(1, 100, 5),
        host(2, { type: "continue" }),
        turnStarted(3),
        codexCompleted(4, 250, 12),
      ),
    ).scenarios;
    expect(scenario?.turns.map((turn) => turn.tokenUsage)).toEqual([
      { input_tokens: 100, output_tokens: 5 },
      { input_tokens: 150, output_tokens: 7 },
    ]);
    expect(scenario?.tokenUsage).toEqual({
      input_tokens: 250,
      output_tokens: 12,
    });
  });

  it("reports usage that was not supplied as missing", () => {
    const [scenario] = report(
      meta("codex/interrupt.meta.json", { provider: "codex" }),
      recording(
        "codex/interrupt.jsonl",
        turnStarted(0),
        host(1, { type: "interrupt_sent" }),
        host(2, { type: "stream_error", message: "aborted" }),
        host(17, { type: "looked_for", file: "a", exists: false }),
        host(18, { type: "continue" }),
        turnStarted(19),
        codexCompleted(20, 300, 9),
      ),
    ).scenarios;
    expect(scenario?.outcome).toBe("interrupted");
    expect(scenario?.turns).toEqual([
      { outcome: "interrupted", durationMs: 2000, tokenUsage: "missing" },
      // The total may hold the aborted turn's tokens, so it is not this one's.
      { outcome: "succeeded", durationMs: 1000, tokenUsage: "missing" },
    ]);
    expect(scenario?.tokenUsage).toEqual({
      input_tokens: 300,
      output_tokens: 9,
    });
  });

  it("tells how each session ended", () => {
    const outcomes = report(
      meta("claude/error.meta.json", { scenario: "error" }),
      recording("claude/error.jsonl", claudeResult(0, { is_error: true })),
      meta("claude/interrupt.meta.json", { scenario: "interrupt" }),
      recording(
        "claude/interrupt.jsonl",
        host(0, { type: "interrupt_sent" }),
        claudeResult(1, { subtype: "error_during_execution", is_error: true }),
      ),
      meta("codex/error.meta.json", { provider: "codex", scenario: "error" }),
      recording("codex/error.jsonl", event(0, { type: "turn.failed" })),
      meta("codex/minimal.meta.json", { provider: "codex" }),
      recording("codex/minimal.jsonl", host(0, { type: "stopped" })),
      meta("codex/subagent.meta.json", { provider: "codex" }),
      recording("codex/subagent.jsonl", turnStarted(0)),
    ).scenarios.map((scenario) => [scenario.outcome, scenario.durationMs]);
    expect(outcomes).toEqual([
      ["failed", 0],
      ["interrupted", 1000],
      ["failed", 0],
      ["stopped", "missing"],
      ["unfinished", 0],
    ]);
  });

  it("says that Codex's usage leaves out its subagents", () => {
    const [scenario] = report(
      meta("codex/subagent.meta.json", { provider: "codex" }),
      recording(
        "codex/subagent.jsonl",
        event(0, {
          type: "item.completed",
          item: { type: "sub_agent_activity" },
        }),
        codexCompleted(1, 1, 1),
      ),
    ).scenarios;
    expect(scenario?.notes).toEqual([
      "The token usage leaves out the subagents'.",
    ]);
  });

  it("describes the environment, keeping Electron's recordings apart", () => {
    const results = report(
      meta("claude/minimal.meta.json", {}),
      recording("claude/minimal.jsonl", init(0), claudeResult(1, {})),
      meta("claude/minimal.electron.meta.json", { electron: "45.0.0" }),
      recording("claude/minimal.electron.jsonl", init(0)),
      meta("codex/minimal.meta.json", {
        provider: "codex",
        model: "model-c",
        sdkVersion: "2.0.0",
        cliVersion: "2.0.1",
      }),
      recording(
        "codex/minimal.jsonl",
        codexCompleted(0, 1, 1),
        host(1, {
          type: "saved_settings",
          turns: [{ model: "model-c", approvalPolicy: "never" }],
        }),
      ),
    );
    expect(results.environment).toEqual({
      recordedOn: ["2030-01-01"],
      operatingSystem: machine.os,
      node: ["26.0.0"],
      electron: ["45.0.0"],
      providers: {
        claude: {
          sdkVersions: ["1.0.0"],
          agentVersions: ["9.9.9"],
          modelsRequested: ["model-a"],
          modelsUsed: "missing",
        },
        codex: {
          sdkVersions: ["2.0.0"],
          agentVersions: ["2.0.1"],
          modelsRequested: ["model-c"],
          modelsUsed: ["model-c"],
        },
      },
    });
    expect(results.scenarios.map((s) => [s.scenario, s.host])).toEqual([
      ["minimal", "electron"],
      ["minimal", "node"],
      ["minimal", "node"],
    ]);
  });

  it("lists what was replaced in each file, without the values", () => {
    const results = report(
      recording(
        "attempts/permission.jsonl",
        event(0, { type: "x", a: "bob@corp.test", b: "bob@corp.test" }),
      ),
    );
    expect(results.scenarios).toEqual([]);
    expect(results.redactions).toEqual([
      {
        file: "recordings/attempts/permission.jsonl",
        replaced: "<EMAIL_1>",
        kind: "email address",
        count: 2,
      },
    ]);
  });
});

describe("review list", () => {
  const opaque = "Zx9Qm4Lp7Rt2Vw8Ks3Nd6Hb1Jc5Gf0Ty2Ue8";

  it("gives every recording, what was replaced and what to look at", () => {
    const { review } = buildResults(
      [
        recording(
          "claude/fix-bug.jsonl",
          event(0, { type: "x", a: "bob@corp.test bob@corp.test" }),
          event(1, {
            type: "x",
            session_id: "4b0c9f3e-1a2b-4c3d-8e9f-0123456789ab",
            stdout: `blob ${opaque}\nexport WORK_CLIENT=initech-secretive\nat /Users/ada/diary/entry.md from 10.1.2.3\nLovelace`,
          }),
          event(2, { type: "x", text: "profile said initrode-project" }),
        ),
        recording("codex/quiet.jsonl", event(0, { type: "x" })),
      ],
      { ...machine, env: { WORK_PROJECT: "initrode-project" } },
    );
    expect(review).toContain("recordings/claude/fix-bug.jsonl");
    expect(review).toContain("<EMAIL_1> (email address) x2");
    expect(review).toContain("recordings/codex/quiet.jsonl");
    expect(review).toContain("Nothing was replaced.");
    expect(review).toMatch(
      /line 2: long opaque string: Zx9Q… \(36 characters\)/,
    );
    expect(review).toMatch(/line 2: environment variable set: WORK_CLIENT/);
    expect(review).toMatch(/line 2: IP address: 10\.1\.2\.3/);
    expect(review).toMatch(/line 2: path in the home directory: <HOME>\/diary/);
    expect(review).toMatch(/line 2: part of a personal name: Love/);
    expect(review).toMatch(
      /line 3: value of the environment variable WORK_PROJECT/,
    );
    expect(review).not.toContain(opaque);
    expect(review).not.toContain("initrode-project");
    expect(review).not.toContain("initech-secretive");
    expect(review).not.toContain("4b0c9f3e");
  });

  it("points at what is left beside a secret's name, without the value", () => {
    const { review } = buildResults(
      [
        recording(
          "claude/a.jsonl",
          event(0, { type: "x", t: "DB_PASSWORD=abc12 token: result" }),
        ),
      ],
      machine,
    );
    expect(review).toContain("line 1: value beside the name DB_PASSWORD");
    expect(review).toContain("line 1: value beside the name token");
    expect(review).not.toContain("abc12");
  });

  it("shows only the first folder of a path in the home directory", () => {
    const { review } = buildResults(
      [
        recording(
          "claude/a.jsonl",
          event(0, { type: "x", t: "/Users/ada/notes/pin-4821.txt" }),
        ),
      ],
      machine,
    );
    expect(review).toContain("path in the home directory: <HOME>/notes/…");
    expect(review).not.toContain("4821");
  });

  it("never prints a secret, replaced or not", () => {
    const secret = `ghp_${"c3D4".repeat(9)}`;
    const { review } = buildResults(
      [recording("claude/a.jsonl", event(0, { type: "x", t: secret }))],
      machine,
    );
    expect(review).toContain("<SECRET_1> (secret) x1");
    expect(review).not.toContain(secret);
  });
});

const capabilityNames = [
  "login",
  "continue",
  "permission request",
  "interrupt",
  "subagents",
  "token usage",
  "streaming",
];

const cite = (line: number, recording = "recordings/claude/fix-bug.jsonl") => ({
  recording,
  line,
});

const judged = () => ({
  capabilities: ["claude", "codex"].flatMap((provider) =>
    capabilityNames.map((capability) => ({
      provider,
      capability,
      status: "supported",
      note: "made up",
      evidence: [cite(1)],
    })),
  ),
  differences: [
    {
      topic: "made up",
      claude: "one way",
      codex: "another",
      impact: "none",
      evidence: [cite(2)],
    },
  ],
});

/** Runs on two made-up lines, with `previous` as the earlier report. */
const rerun = (previous: unknown) =>
  buildResults(
    [recording("claude/fix-bug.jsonl", init(0), claudeResult(1, {}))],
    machine,
    previous,
  ).report;

describe("judgments", () => {
  it("keeps what was judged when the results are built again", () => {
    const first = rerun(judged());
    expect(first).toMatchObject(judged());
    expect(rerun(JSON.parse(JSON.stringify(first)))).toEqual(first);
  });
});

describe("citations", () => {
  it.each([
    ["a recording that is not there", cite(1, "recordings/codex/a.jsonl")],
    ["a line past the end", cite(3)],
  ])("rejects a judgment that cites %s", (_, evidence) => {
    for (const section of ["capabilities", "differences"] as const) {
      const report = judged();
      report[section][0] = { ...report[section][0], evidence: [evidence] };
      expect(() => rerun(report)).toThrow(
        `${evidence.recording}:${evidence.line}`,
      );
    }
  });
});

describe("completeness", () => {
  const changed = (change: (report: ReturnType<typeof judged>) => void) => {
    const report = judged();
    change(report);
    return () => rerun(report);
  };

  it("needs every capability of both providers, once", () => {
    expect(changed((r) => r.capabilities.pop())).toThrow("codex streaming");
    expect(
      changed((r) => r.capabilities.push(...r.capabilities.slice(0, 1))),
    ).toThrow("claude login");
  });

  it("needs evidence for a judgment, or a reason for what was not tried", () => {
    const first = (status: string, note: string) =>
      changed((r) => {
        r.capabilities[0] = {
          ...r.capabilities[0],
          status,
          note,
          evidence: [],
        } as (typeof r.capabilities)[number];
      });
    expect(first("supported", "made up")).toThrow("evidence");
    expect(first("untested", "")).toThrow("note");
    expect(first("untested", "not tried")).not.toThrow();
    expect(
      changed((r) => {
        r.differences[0] = {
          ...r.differences[0],
          evidence: [],
        } as (typeof r.differences)[number];
      }),
    ).toThrow("evidence");
  });

  it("needs both judged parts, or neither", () => {
    const { capabilities } = judged();
    expect(() => rerun({ capabilities })).toThrow("differences");
  });
});
