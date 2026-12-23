import { type Fields, isObject } from "./json.ts";
import { createRedactor, type Machine, type Replaced } from "./redact.ts";
import { buildReport } from "./report.ts";
import { buildReview } from "./review.ts";

export type { Machine };

/** A file of the raw output, its path relative to the raw folder. */
export type RawFile = { path: string; content: string };

/** A JSON value with `change` applied to every string, keys included. */
function mapStrings(
  value: unknown,
  change: (text: string, key?: string) => string,
  skip: (owner: Fields, key: string) => boolean,
  key?: string,
): unknown {
  if (typeof value === "string") return change(value, key);
  // Identifiers can be numbers too.
  if (typeof value === "number" && key !== undefined) {
    const text = String(value);
    const changed = change(text, key);
    return changed === text ? value : changed;
  }
  if (Array.isArray(value)) {
    return value.map((item) => mapStrings(item, change, skip, key));
  }
  if (!isObject(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([name, item]) => [
      change(name),
      skip(value, name) ? item : mapStrings(item, change, skip, name),
    ]),
  );
}

type Piece = { delta: Fields; field: string };

/**
 * Text that a provider streams in pieces, which have to be read as one: a path
 * or a secret can be cut between two of them.
 */
function streamedPieces(lines: unknown[]) {
  const streams = new Map<string, Piece[]>();
  for (const line of lines) {
    if (!isObject(line) || !isObject(line.event)) continue;
    const { event: inner, api_message_id, parent_tool_use_id } = line.event;
    if (!isObject(inner) || !isObject(inner.delta)) continue;
    const { delta } = inner;
    for (const field of ["text", "partial_json", "thinking"]) {
      if (typeof delta[field] !== "string") continue;
      const key = JSON.stringify([
        api_message_id,
        parent_tool_use_id,
        inner.index,
        field,
      ]);
      const pieces = streams.get(key) ?? [];
      pieces.push({ delta, field });
      streams.set(key, pieces);
    }
  }
  return [...streams.values()];
}

const joined = (pieces: Piece[]) =>
  pieces.map(({ delta, field }) => delta[field] as string);

function parse({ path, content }: RawFile): unknown[] {
  const texts = path.endsWith(".jsonl")
    ? content.split("\n").filter((line) => line.trim())
    : [content];
  return texts.map((text, index) => {
    try {
      return JSON.parse(text);
    } catch {
      // The parser's own message would quote the line.
      throw new Error(`${path}:${index + 1} is not JSON`);
    }
  });
}

/** Raw output in; redacted recordings, report and review list out. */
export function buildResults(files: RawFile[], machine: Machine) {
  const redactor = createRedactor(machine);
  const parsed = [...files]
    .sort((a, b) => a.path.localeCompare(b.path))
    .map((file) => ({ path: file.path, lines: parse(file) }));

  // Everything is learned first, so that a value known from one place is
  // replaced in all others.
  for (const { lines } of parsed) {
    for (const pieces of streamedPieces(lines)) {
      redactor.detect(joined(pieces).join(""));
    }
    for (const line of lines) {
      mapStrings(
        line,
        (text, key) => {
          redactor.detect(text, key);
          return text;
        },
        () => false,
      );
    }
  }

  const redactions: { file: string; replaced: Map<string, Replaced> }[] = [];
  const redacted = parsed.map(({ path, lines }) => {
    const replaced = new Map<string, Replaced>();
    redactions.push({ file: path, replaced });
    const done = new Map<Fields, string>();
    for (const pieces of streamedPieces(lines)) {
      const texts = redactor.replace(joined(pieces), replaced);
      pieces.forEach(({ delta, field }, index) => {
        delta[field] = texts[index];
        done.set(delta, field);
      });
    }
    return {
      path,
      lines: lines.map((line) =>
        mapStrings(
          line,
          (text) => redactor.replace([text], replaced)[0] as string,
          (owner, name) => done.get(owner) === name,
        ),
      ),
    };
  });

  const recordings = redacted.map(({ path, lines }) => ({
    path: `recordings/${path}`,
    content: path.endsWith(".jsonl")
      ? lines.map((line) => `${JSON.stringify(line)}\n`).join("")
      : `${JSON.stringify(lines[0], null, 2)}\n`,
  }));

  const replacements = redactions.flatMap(({ file, replaced }) =>
    Array.from(replaced.values(), ({ placeholder, kind, count }) => ({
      file: `recordings/${file}`,
      replaced: placeholder,
      kind,
      count,
    })),
  );
  return {
    recordings,
    report: buildReport(redacted, machine.os, replacements),
    review: buildReview(redacted, replacements, machine),
  };
}
