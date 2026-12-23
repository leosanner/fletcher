import { type Fields, isObject } from "./json.ts";
import {
  createRedactor,
  type Machine,
  namesId,
  type Replaced,
} from "./redact.ts";
import { buildReport, publishedPath } from "./report.ts";
import { buildReview } from "./review.ts";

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
  if (typeof value === "number" && key !== undefined && namesId(key)) {
    const text = String(value);
    const changed = change(text, key);
    return changed === text ? value : changed;
  }
  if (Array.isArray(value)) {
    return value.map((item) => mapStrings(item, change, skip, key));
  }
  if (!isObject(value)) return value;
  const out: Fields = {};
  for (const [name, item] of Object.entries(value)) {
    // Two keys may get the same placeholder, and neither may be lost.
    const changed = change(name);
    let unused = changed;
    for (let i = 2; Object.hasOwn(out, unused); i++) {
      unused = `${changed} (${i})`;
    }
    out[unused] = skip(value, name)
      ? item
      : mapStrings(item, change, skip, name);
  }
  return out;
}

type Piece = { delta: Fields; field: string };

/**
 * Text that a provider streams in pieces, which have to be read as one: a path
 * or a secret can be cut between two of them.
 */
function streamedPieces(lines: unknown[]) {
  const streams: Piece[][] = [];
  const open = new Map<string, Piece[]>();
  // A new message or block starts new text under the same index.
  const close = (prefix: string) => {
    for (const key of open.keys()) {
      if (key.startsWith(prefix)) open.delete(key);
    }
  };
  for (const line of lines) {
    if (!isObject(line) || !isObject(line.event)) continue;
    const { event: inner, parent_tool_use_id: parent = null } = line.event;
    if (!isObject(inner)) continue;
    const owner = `${parent} `;
    if (inner.type === "message_start") close(owner);
    if (inner.type === "content_block_start") close(`${owner}${inner.index} `);
    const { delta } = inner;
    if (!isObject(delta)) continue;
    for (const field of ["text", "partial_json", "thinking", "signature"]) {
      if (typeof delta[field] !== "string") continue;
      const key = `${owner}${inner.index} ${field}`;
      let pieces = open.get(key);
      if (!pieces) {
        pieces = [];
        open.set(key, pieces);
        streams.push(pieces);
      }
      pieces.push({ delta, field });
    }
  }
  return streams;
}

const joined = (pieces: Piece[]) =>
  pieces.map(({ delta, field }) => delta[field] as string);

/** Puts each streamed signature in its first piece, to be replaced as one. */
function rejoinSignatures(lines: unknown[]) {
  for (const pieces of streamedPieces(lines)) {
    if (pieces[0]?.field !== "signature") continue;
    const whole = joined(pieces).join("");
    pieces.forEach(({ delta }, index) => {
      delta.signature = index ? "" : whole;
    });
  }
}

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

/**
 * Raw output in; redacted recordings, report and review list out. What was
 * judged in `previous`, an earlier report, is kept.
 */
export function buildResults(
  files: RawFile[],
  machine: Machine,
  previous?: unknown,
) {
  const redactor = createRedactor(machine);
  const parsed = [...files]
    .sort((a, b) => a.path.localeCompare(b.path))
    .map((file) => ({ path: file.path, lines: parse(file) }));

  // Everything is learned first, so that a value known from one place is
  // replaced in all others.
  for (const { lines } of parsed) {
    for (const pieces of streamedPieces(lines)) {
      const texts = joined(pieces);
      const text = texts.join("");
      redactor.detect(text);
      // Where a piece starts, a value can begin right after a letter.
      let start = 0;
      for (const piece of texts) {
        if (start) redactor.detect(text.slice(start, start + 4096));
        start += piece.length;
      }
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
    rejoinSignatures(lines);
    for (const line of lines) redactor.withholdFields(line, replaced);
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
    path: publishedPath(path),
    content: path.endsWith(".jsonl")
      ? lines.map((line) => `${JSON.stringify(line)}\n`).join("")
      : `${JSON.stringify(lines[0], null, 2)}\n`,
  }));

  const replacements = redactions.flatMap(({ file, replaced }) =>
    Array.from(replaced.values(), ({ placeholder, kind, count }) => ({
      file: publishedPath(file),
      replaced: placeholder,
      kind,
      count,
    })),
  );
  return {
    recordings,
    report: buildReport(redacted, machine.os, replacements, previous),
    review: buildReview(redacted, replacements, machine),
  };
}
