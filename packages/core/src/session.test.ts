/// <reference types="node" />
// The recordings are read from disk here; the app bundles them instead.
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import type { RecordingName } from "./run";
import {
  nextArrival,
  readRecording,
  type SessionEntry,
  sessionAt,
} from "./session";

/** One of the spike's real recordings. */
function recording(name: RecordingName) {
  const file = new URL(
    `../../../docs/research/agent-sessions/recordings/${name}.jsonl`,
    import.meta.url,
  );
  return readRecording(name, readFileSync(file, "utf8"));
}

/**
 * For what the spike did not try, so no real recording shows it: one made of
 * these lines, arriving together.
 */
function invented(name: RecordingName, ...lines: object[]) {
  const receivedAt = "2026-12-23T00:00:00.000Z";
  const jsonl = lines.map((line) => JSON.stringify({ receivedAt, ...line }));
  return readRecording(name, jsonl.join("\n"));
}

const kinds = (entries: SessionEntry[]) => entries.map((entry) => entry.kind);

test("a Claude session reads as its commands and its last message", () => {
  const entries = sessionAt(recording("claude/fix-bug"));
  // The empty thinking blocks between them are left out.
  expect(kinds(entries)).toEqual(["command", "command", "command", "message"]);
  expect(entries[0]).toMatchObject({
    command:
      "git ls-files | head -100; cat README* package.json pyproject.toml Makefile 2>/dev/null",
    state: "failed",
    output: expect.stringContaining("no matches found"),
  });
  expect(entries[2]).toMatchObject({
    state: "done",
    output: expect.stringContaining("pass 1"),
  });
});

test("Claude's text grows as it arrives, and is shown once", () => {
  const session = recording("claude/fix-bug");
  const whole = sessionAt(session).at(-1);
  // Its pieces arrive some 7.3 seconds in, before the whole block.
  const partial = sessionAt(session, 7330).at(-1);
  if (whole?.kind !== "message" || partial?.kind !== "message") {
    throw new Error("The session does not end in a message");
  }
  expect(whole.text).toMatch(/^I fixed the bug, and the test now passes/);
  expect(whole.text.startsWith(partial.text)).toBe(true);
  expect(partial.text.length).toBeLessThan(whole.text.length);
  expect(partial.id).toBe(whole.id);
});

test("a command is running until its result arrives", () => {
  const session = recording("claude/fix-bug");
  // The first command is called 1.4 seconds in and answers 1.7 seconds in.
  expect(sessionAt(session, 1000)).toEqual([]);
  const [called] = sessionAt(session, 1500);
  expect(called).toMatchObject({ kind: "command", state: "running" });
  expect(called).not.toHaveProperty("output");
});

test("a Claude subagent is one entry, without what it did inside", () => {
  const entries = sessionAt(recording("claude/subagent"));
  expect(kinds(entries)).toEqual(["subagent", "message"]);
  expect(entries[0]).toMatchObject({ task: "Read cart code and tests" });
});

test("a refused file edit failed, and says why", () => {
  const [edit] = sessionAt(recording("claude/permission"));
  expect(edit).toMatchObject({
    kind: "edit",
    path: "<TMPDIR_1>/permission-check.txt",
    state: "failed",
    output: "Only work inside the current directory.",
  });
});

test("an interrupted Claude command was stopped, which is no error", () => {
  const entries = sessionAt(recording("claude/interrupt"));
  expect(kinds(entries)).toEqual(["command", "message"]);
  // What the SDK then tells the agent is not the command's output.
  expect(entries[0]).toMatchObject({ state: "stopped" });
  expect(entries[0]).not.toHaveProperty("output");
});

test("a Claude session error is shown once, in the provider's words", () => {
  expect(sessionAt(recording("claude/error"))).toEqual([
    expect.objectContaining({
      kind: "error",
      message: expect.stringContaining("fletcher-no-such-model"),
    }),
  ]);
});

test("a Codex command or file change is shown once, not with its call", () => {
  const entries = sessionAt(recording("codex/fix-bug"));
  expect(kinds(entries)).toEqual([
    "message",
    "command",
    "command",
    "command",
    "edit",
    "command",
    "message",
  ]);
  expect(entries[3]).toMatchObject({
    command: "/bin/zsh -lc 'npm test'",
    state: "failed",
  });
  // The path and the kind of change: Codex sends no diff.
  expect(entries[4]).toEqual({
    id: expect.any(String),
    kind: "edit",
    path: "<TMPDIR_1>/fletcher-sample-Wjrh8Z/src/cart.js",
    change: "update",
    state: "done",
  });
});

test("a Codex subagent has no task, because Codex does not send it", () => {
  const entries = sessionAt(recording("codex/subagent"));
  expect(kinds(entries)).toEqual(["message", "subagent", "message"]);
  expect(entries[1]).not.toHaveProperty("task");
});

test("an interrupted Codex command was stopped, and the session goes on", () => {
  const entries = sessionAt(recording("codex/interrupt"));
  expect(kinds(entries)).toEqual(["message", "command", "message"]);
  expect(entries[1]).toMatchObject({ state: "stopped" });
});

test("a Codex session error is shown once", () => {
  expect(sessionAt(recording("codex/error"))).toEqual([
    expect.objectContaining({
      kind: "error",
      message:
        "The 'fletcher-no-such-model' model is not supported when using Codex with a ChatGPT account.",
    }),
  ]);
});

test("a later turn does not overwrite an earlier one with the same ids", () => {
  const entries = sessionAt(recording("codex/continue"));
  expect(entries).toMatchObject([{ text: "OK" }, { text: "heron-42" }]);
  expect(new Set(entries.map((entry) => entry.id)).size).toBe(2);
});

test("the next arrival tells when there is more to show", () => {
  const session = recording("codex/continue");
  expect(nextArrival(session, 0)).toBeGreaterThan(0);
  expect(nextArrival(session, Number.POSITIVE_INFINITY)).toBeUndefined();
});

test("text cut off by an interrupt is not overwritten by the next", () => {
  const stream = (event: object) => ({
    event: { type: "stream_event", event },
  });
  const session = invented(
    "claude/cut-off",
    stream({ type: "message_start", message: { id: "one" } }),
    stream({
      type: "content_block_delta",
      index: 0,
      delta: { type: "text_delta", text: "Half a" },
    }),
    { host: { type: "interrupt_sent" } },
    { event: { type: "system", subtype: "init" } },
    {
      event: {
        type: "assistant",
        message: { id: "two", content: [{ type: "text", text: "Next." }] },
      },
    },
  );
  expect(sessionAt(session)).toMatchObject([
    { text: "Half a" },
    { text: "Next." },
  ]);
});

test("a stopped Codex command stays stopped, whatever arrives later", () => {
  const item = (type: string, status: string) => ({
    event: {
      type,
      item: { id: "item_0", type: "command_execution", status },
    },
  });
  const session = invented(
    "codex/late",
    item("item.started", "in_progress"),
    { host: { type: "interrupt_sent" } },
    item("item.completed", "failed"),
  );
  expect(sessionAt(session)).toMatchObject([{ state: "stopped" }]);
});

test("a session stopped by the developer shows what was under way as stopped", () => {
  const source = recording("codex/fix-bug");
  const running = source.lines.find((_, index) =>
    sessionAt(source, source.lines[index].at).some(
      (entry) => "state" in entry && entry.state === "running",
    ),
  );
  const stopped = sessionAt(source, running?.at, true);
  expect(
    stopped.some((entry) => "state" in entry && entry.state === "stopped"),
  ).toBe(true);
  expect(
    stopped.filter((entry) => "state" in entry && entry.state === "running"),
  ).toEqual([]);
});
