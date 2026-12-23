import { fields, isObject } from "./json.ts";
import {
  environmentValues,
  escapePattern,
  type Machine,
  secretAssignments,
} from "./redact.ts";
import { publishedPath, type RawOutput, type Report } from "./report.ts";

// The list the developer reads before approving anything. It points at what is
// left that may be sensitive, without ever quoting a whole value.

/** Enough of a value to find it, and no more. */
const mask = (value: string) =>
  `${value.slice(0, 4)}… (${value.length} characters)`;

const opaque = /[A-Za-z0-9+_=-]{32,}/g;
const looksRandom = (value: string) =>
  /[a-z]/.test(value) && /[A-Z]/.test(value) && /\d/.test(value);
// Identifiers that the providers make up, which only relate events.
const identifierKey = /(id|ids|uuid|uuids|signature)$/i;
const identifierValue = /^(toolu|msg|req|call|fc|rs)_/;

const assignment = /^(?:export |declare -x )?([A-Z][A-Z0-9_]{2,})=(?=\S)/gm;
const ipAddress = /(?<![\d.])(\d{1,3}\.){3}\d{1,3}(?![\d.])/g;
const webAddress = /(?<=https?:\/\/)[^\s/"'`<>()[\]]+\.[^\s/"'`<>()[\]]+/g;
const homePath = /<HOME>\/[^\s"'`:;,()[\]]*/g;

// Set by the system or the package manager, and seen everywhere.
const ordinaryVariable =
  /^(PATH|HOME|PWD|OLDPWD|SHELL|TERM\w*|LANG|LC_\w+|TMPDIR|USER|LOGNAME|_|INIT_CWD|NODE|npm_\w+|pnpm_\w+|PNPM_\w+)$/;

// Kept because the spec leaves event data as it is; the developer decides.
const keptFields: Record<string, string> = {
  rate_limit_info: "account usage limits are kept",
  credential_expires_at: "the login's expiry time is kept",
  signature: "opaque signatures are kept",
};

function lookAt(
  text: string,
  key: string,
  machine: Machine,
  found: (finding: string) => void,
) {
  if (!identifierKey.test(key)) {
    for (const [value] of text.matchAll(opaque)) {
      if (looksRandom(value) && !identifierValue.test(value)) {
        found(`long opaque string: ${mask(value)}`);
      }
    }
  }
  for (const match of text.matchAll(assignment)) {
    found(`environment variable set: ${match[1]}`);
  }
  for (const [address] of text.matchAll(ipAddress)) {
    if (address !== "127.0.0.1" && address !== "0.0.0.0") {
      found(`IP address: ${address}`);
    }
  }
  for (const [host] of text.matchAll(webAddress)) found(`web address: ${host}`);
  for (const { name, value } of secretAssignments(text)) {
    if (!value.startsWith("<")) found(`value beside the name ${name}`);
  }
  for (const [path] of text.matchAll(homePath)) {
    // The names further down may say more than the list should.
    const [home, first = "", ...rest] = path.split("/");
    const folder = first.replace(opaque, (part) => mask(part));
    const more = rest.length ? "/…" : "";
    found(`path in the home directory: ${home}/${folder}${more}`);
  }
  for (const part of machine.names.flatMap((name) => name.split(/\s+/))) {
    if (part.length < 3) continue;
    const word = new RegExp(
      `(?<![A-Za-z])${escapePattern(part)}(?![A-Za-z])`,
      "i",
    );
    if (word.test(text)) found(`part of a personal name: ${mask(part)}`);
  }
  for (const { name, value } of environmentValues(machine.env, 8)) {
    if (!ordinaryVariable.test(name) && text.includes(value)) {
      found(`value of the environment variable ${name}`);
    }
  }
}

function walk(
  value: unknown,
  key: string,
  visit: (text: string, key: string) => void,
) {
  if (typeof value === "string") visit(value, key);
  else if (Array.isArray(value)) {
    for (const item of value) walk(item, key, visit);
  } else if (isObject(value)) {
    for (const [name, item] of Object.entries(value)) walk(item, name, visit);
  }
}

/** Each finding once, with the lines it is on. */
function findings({ lines }: RawOutput, machine: Machine) {
  const found = new Map<string, number[]>();
  const kept = new Set<string>();
  lines.forEach((line, index) => {
    walk(fields(line), "", (text, key) => {
      lookAt(text, key, machine, (finding) => {
        const at = found.get(finding) ?? [];
        if (!at.includes(index + 1)) at.push(index + 1);
        found.set(finding, at);
      });
    });
    JSON.stringify(line, (key, value) => {
      if (Object.hasOwn(keptFields, key)) kept.add(keptFields[key] as string);
      return value;
    });
  });
  return [
    ...Array.from(found, ([finding, at]) => {
      const more = at.length > 1 ? ` (and ${at.length - 1} more lines)` : "";
      return `line ${at[0]}: ${finding}${more}`;
    }),
    ...kept,
  ];
}

export function buildReview(
  recorded: RawOutput[],
  redactions: Report["redactions"],
  machine: Machine,
): string {
  const sections = recorded.map((recording) => {
    const file = publishedPath(recording.path);
    const replaced = redactions
      .filter((redaction) => redaction.file === file)
      .map((r) => `- ${r.replaced} (${r.kind}) x${r.count}`);
    const suspicious = findings(recording, machine).map((f) => `- ${f}`);
    return [
      `## ${file}`,
      "",
      ...(replaced.length
        ? ["Replaced:", ...replaced]
        : ["Nothing was replaced."]),
      ...(suspicious.length
        ? ["", "**Still looks sensitive, check:**", ...suspicious]
        : []),
    ].join("\n");
  });
  return [
    "# Files to review before publishing",
    "Read every file before approving it: this list cannot find everything.",
    ...sections,
    "",
  ].join("\n\n");
}
