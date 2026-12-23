// Finds what identifies the developer or grants access, and replaces it with a
// placeholder. A value gets the same placeholder wherever it appears, so that
// related events can still be matched.

/** What is known about the developer and their machine, beyond the recordings. */
export type Machine = {
  homeDir: string;
  /** The repository the spike ran from. */
  repoDir: string;
  username: string;
  hostname: string;
  /** The developer's names, as git and the accounts have them. */
  names: string[];
  emails: string[];
  accountIds: string[];
  env: Record<string, string | undefined>;
  os: { platform: string; release: string; arch: string };
};

const kinds = {
  REPO: "path of the repository",
  HOME: "home directory",
  TMPDIR: "temporary directory",
  USER: "username",
  HOST: "machine name",
  NAME: "personal name",
  EMAIL: "email address",
  ID: "account or organisation identifier",
  SECRET: "secret",
  USAGE: "subscription usage level",
  RESET: "usage limit reset time",
  OVERAGE: "overage status",
  EXPIRY: "login expiry time",
  SIGNATURE: "thinking signature",
  PID: "process id",
  UID: "numeric user id",
  TIME: "local file time",
};
type Label = keyof typeof kinds;

// There is only one of each, so their placeholders carry no number.
const single: Label[] = ["REPO", "HOME"];

/** Where a value counts as a match, around the value itself. */
type Context = { before?: string; after?: string };

const wholeWord = {
  before: "(?<![A-Za-z0-9])",
  after: "(?![A-Za-z0-9])",
};
const wholeSegment = { after: "(?![A-Za-z0-9_])" };

/** What one placeholder stands for: forms of one value share it. */
type Identity = { label: Label; identity: string };

type Value = Identity & {
  pattern: string;
  length: number;
};

export type Replaced = { placeholder: string; kind: string; count: number };

export const escapePattern = (text: string) =>
  text.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");

/** How Claude Code writes a path into the name of a directory. */
const mangle = (path: string) => path.replace(/[^A-Za-z0-9]/g, "-");

const secretEnding =
  /(api[_-]?key|access[_-]?key([_-]?id)?|private[_-]?key|token|secret([_-]?(access[_-]?)?key)?|passw(or)?d|credentials?|cookie|authorization)$/i;
const secretVariable =
  /(^|_)(KEY|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIALS?|PASS)(_[A-Z0-9]+)*$/;

/** Whether a field or variable of this name holds a secret. */
export const namesSecret = (name: string) =>
  secretEnding.test(name) || secretVariable.test(name);

const idKey =
  /^((chatgpt_)?(account|organi[sz]ation|org|user)_?(id|uuid)|(organi[sz]ation|org)_?name)$/i;

export const namesId = (name: string) => idKey.test(name);

// Words that stand where a value would in types, code and HTTP headers.
const notAValue =
  /^(string|number|boolean|undefined|null|true|false|object|unknown|required|optional|redacted|bearer|basic)\b[^A-Za-z0-9]*$/i;
const reference = /^(\$\{?\w+\}?$|\$\(|<)/;
const dottedName = /^[A-Za-z_]\w*(\??\.[A-Za-z_]\w*)+\W*$/;
const call = /^[A-Za-z_][\w.]*\(/;
const plainWord = /^[A-Za-z_]+\W*$/;

type Assignment = {
  name: string;
  value: string;
  quoted: boolean;
  /** `NAME=value`, as environments write it: no spaces, an upper case name. */
  variable: boolean;
};

const assignmentHead =
  /(?<![A-Za-z0-9_-])([A-Za-z0-9_-]+)\\?["']?([ \t]*[:=][ \t]*)/g;
const assignedValue =
  /\\"([^"\\\r\n]+)\\"|"([^"\r\n]+)"|'([^'\r\n]+)'|([^\s"',;`\\]+)/y;

/** Everything in `text` that gives a secret-like name a value. */
export function* secretAssignments(text: string): Generator<Assignment> {
  for (const head of text.matchAll(assignmentHead)) {
    const [whole, name = "", separator] = head;
    if (!namesSecret(name)) continue;
    assignedValue.lastIndex = head.index + whole.length;
    const match = assignedValue.exec(text);
    if (!match) continue;
    const [, escaped, double, single, bare] = match;
    yield {
      name,
      value: escaped ?? double ?? single ?? bare ?? "",
      quoted: bare === undefined,
      variable: separator === "=" && name === name.toUpperCase(),
    };
  }
}

/** Whether what a secret-like name holds is a secret, and not code or a type. */
function isCredential({ name, value, quoted, variable }: Assignment) {
  if (value.length < 6) return false;
  if (notAValue.test(value) || reference.test(value)) return false;
  if (/^\d+$/.test(value) && !/passw|secret/i.test(name)) return false;
  if (quoted) return true;
  if (dottedName.test(value) || call.test(value)) return false;
  return variable || !plainWord.test(value);
}

/** The variables long enough to be searched for, and not merely a path. */
export const environmentValues = (env: Machine["env"], minLength: number) =>
  Object.entries(env).flatMap(([name, value]) =>
    value && value.length >= minLength && !value.startsWith("/")
      ? [{ name, value }]
      : [],
  );

// Each captures the secret in its first group, or is the secret as a whole.
const secretPatterns = [
  /(?<![A-Za-z0-9])sk-(?=[A-Za-z_-]*\d)[A-Za-z0-9_-]{16,}/g,
  /(?<![A-Za-z0-9])(gh[pousr]|github_pat|glpat|npm|hf|napi|vcp|whsec|[rs]k_live|[rs]k_test)[_-][A-Za-z0-9_-]{16,}/g,
  /(?<![A-Za-z0-9])(AKIA|ASIA)[A-Z0-9]{16}(?![A-Za-z0-9])/g,
  /(?<![A-Za-z0-9])AIza[A-Za-z0-9_-]{30,}/g,
  /(?<![A-Za-z0-9])xox[abprs]-[A-Za-z0-9-]{10,}/g,
  /(?<![A-Za-z0-9])eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  /Bearer\s+((?=[A-Za-z._~+/=-]*\d)[A-Za-z0-9._~+/=-]{8,})/g,
  /Authorization["']?[ \t]*[:=][ \t]*["']?(?:Basic|Bearer|Token|ApiKey)[ \t]+([A-Za-z0-9._~+/=-]{8,})/gi,
  /Cookie:[ \t]*([^\r\n"'=]+=[^\r\n"']+)/gi,
];

const urlPassword = /[a-z][a-z0-9+.-]*:\/\/[^/\s:@"']*:([^@\s/"'<]+)@/gi;

const emailPattern =
  /(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;

const idPatterns = [
  /(?<![A-Za-z0-9])(?:org|user)-[A-Za-z0-9]{20,}/g,
  /(?:account|organi[sz]ation|org)[_-]?(?:id|uuid)["']?\s*[:=]\s*["']?((?=[A-Za-z_-]*\d)[A-Za-z0-9_-]{6,})/gi,
];

// The system's temporary directory is different for every user.
const temporaryPatterns = [
  /(?:\/private)?\/var\/folders\/[A-Za-z0-9_+-]{2}\/[A-Za-z0-9_+-]+(?:\/[TC0](?![A-Za-z0-9_]))?/g,
  /(?<=-)(?:private-)?var-folders-[A-Za-z0-9]{2}-[A-Za-z0-9-]+?-T(?![A-Za-z0-9])/g,
];

// Fields that describe the account, whatever they hold. Claude's names, and the
// snake case that Codex's saved sessions use.
const limitFields: Record<string, Label> = {
  surpassedThreshold: "USAGE",
  used_percent: "USAGE",
  resetsAt: "RESET",
  resets_at: "RESET",
  resets_in_seconds: "RESET",
  overageResetsAt: "RESET",
  overageStatus: "OVERAGE",
  overageDisabledReason: "OVERAGE",
  isUsingOverage: "OVERAGE",
  credential_expires_at: "EXPIRY",
  credentialExpiresAt: "EXPIRY",
};

// Where `utilization` is the account's, and not some machine's load.
const limitOwners = ["rate_limit_info", "rate_limits", "rateLimits"];

// What carries a thinking block's signature, whole or as a piece of it.
const signatureOwners = ["thinking", "signature_delta"];

/** What a field gives away by its name, whatever it holds. */
function fieldLabel(
  owner: Record<string, unknown>,
  name: string,
  inLimits: boolean,
): Label | undefined {
  if (name === "signature" && signatureOwners.includes(owner.type as string)) {
    return "SIGNATURE";
  }
  if (name === "utilization" && inLimits) return "USAGE";
  if (Object.hasOwn(limitFields, name)) return limitFields[name];
}

/** A value that only what is around it tells apart from other text. */
type Placed = { label: Label; value: string; context: Required<Context> };

// An entry of `ls -l`, up to its file's time. That time is local, so beside the
// events' UTC times it gives away the time zone. Other dates are event data.
const listingEntry =
  "(?<=(?:^|\\n)[ \\t]*(?:\\d+[ \\t]+)*[-bcdlps][-rwxsStT]{9}[@+.]?[ \\t]+\\d+(?:[ \\t]+[^ \\t\\n]+){2}[ \\t]+\\d+(?:[.,]\\d+)?[BKMGTP]?i?[ \\t]+)";
const monthDay =
  "(?:[A-Z][a-z]{2}[ \\t]+\\d{1,2}|\\d{1,2}[ \\t]+[A-Z][a-z]{2})";
const isoTime =
  "\\d{4}-\\d\\d-\\d\\d[ \\t]+\\d\\d:\\d\\d(?::\\d\\d(?:\\.\\d+)?)?(?:[ \\t]+[+-]\\d{4})?";

const placed: Placed[] = [
  {
    label: "TIME",
    value: `(?:${monthDay}[ \\t]+(?:\\d\\d:\\d\\d|\\d{4})|${isoTime})`,
    context: { before: listingEntry, after: "" },
  },
  {
    label: "PID",
    value: "\\d+",
    context: {
      before: "(?<=/(?:[A-Za-z._-]*[._-])?)",
      after: "(?=\\.sock(?![A-Za-z0-9]))",
    },
  },
  {
    // Claude Code names its temporary directory after the user's id.
    label: "UID",
    value: "\\d+",
    context: {
      before:
        "(?<=(?:[/-]tmp|var[/-]folders[/-][^/\\s]{2}[/-][^/\\s]+?[/-]T)[/-]claude-)",
      after: "(?![A-Za-z0-9])",
    },
  },
  {
    // In the text of a message about a limit, with its time zone.
    label: "RESET",
    value:
      "(?:[A-Z][a-z]{2} \\d{1,2},? (?:at )?)?\\d{1,2}(?::\\d\\d(?: ?[ap]m)?| ?[ap]m)(?: \\([A-Za-z_]+(?:/[A-Za-z_+-]+)+\\))?",
    context: {
      before: "(?<=\\bresets (?:at )?)",
      after: "(?![A-Za-z0-9])",
    },
  },
  {
    label: "RESET",
    value: "\\d+",
    context: { before: "(?<=limit reached\\|)", after: "" },
  },
];

export function createRedactor(machine: Machine) {
  const values = new Map<string, Value>();

  function add(
    label: Label,
    value: string,
    context: Context = {},
    identity = value.toLowerCase(),
  ) {
    const pattern = `${context.before ?? ""}${escapePattern(value)}${context.after ?? ""}`;
    if (!values.has(pattern)) {
      values.set(pattern, { label, identity, pattern, length: value.length });
    }
  }

  for (const [label, path] of [
    ["REPO", machine.repoDir],
    ["HOME", machine.homeDir],
  ] as const) {
    add(label, path, wholeSegment, label);
    add(
      label,
      mangle(path).slice(1),
      { before: "(?<=-)", ...wholeSegment },
      label,
    );
  }
  add("USER", machine.username, wholeWord);
  for (const host of [machine.hostname, machine.hostname.replace(/\..*/, "")]) {
    if (host.length > 3 && host !== "localhost") add("HOST", host, wholeWord);
  }
  for (const name of machine.names) {
    if (name.length > 2) add("NAME", name, wholeWord);
  }
  for (const email of machine.emails) add("EMAIL", email);
  for (const id of machine.accountIds) add("ID", id);
  /** A secret is also looked for as URLs and base64 would write it. */
  function addSecret(secret: string) {
    add("SECRET", secret);
    const bytes = Buffer.from(secret);
    for (const form of [
      bytes.toString("base64").replace(/=+$/, ""),
      bytes.toString("base64url"),
      encodeURIComponent(secret.toWellFormed()),
    ]) {
      add("SECRET", form, {}, secret.toLowerCase());
    }
  }
  for (const { name, value } of environmentValues(machine.env, 6)) {
    if (namesSecret(name) && !/^\d+$/.test(value)) addSecret(value);
  }

  function addMatches(label: Label, patterns: RegExp[], text: string) {
    for (const pattern of patterns) {
      for (const match of text.matchAll(pattern)) {
        const value =
          pattern === emailPattern ? match[0] : (match[1] ?? match[0]);
        add(label, value);
      }
    }
  }

  /** Learns the values in `text`, which `key` names where it is a field. */
  function detect(text: string, key?: string) {
    if (key !== undefined) {
      if (
        namesSecret(key) &&
        isCredential({ name: key, value: text, quoted: true, variable: false })
      ) {
        addSecret(text);
      }
      if (namesId(key) && text.length >= 6 && !notAValue.test(text)) {
        add("ID", text);
      }
    }
    for (const { label, value, context } of placed) {
      const { before, after } = context;
      const pattern = new RegExp(`${before}${value}${after}`, "g");
      for (const [found] of text.matchAll(pattern)) add(label, found, context);
    }
    for (const pattern of temporaryPatterns) {
      for (const [path] of text.matchAll(pattern)) {
        add("TMPDIR", path, {}, mangle(path).replace(/^-?(private-)?/, ""));
      }
    }
    for (const match of text.matchAll(/\/(?:Users|home)\/([A-Za-z0-9._-]+)/g)) {
      const user = (match[1] as string).replace(/\.+$/, "");
      // Only in a path: elsewhere the same letters may be an ordinary word.
      if (user && user !== "Shared") {
        add("USER", user, {
          before: "(?<=/(?:Users|home)/)",
          after: wholeWord.after,
        });
      }
    }
    for (const [, password = ""] of text.matchAll(urlPassword)) {
      // Too short to be told apart from other text, except where it is.
      if (password.length >= 6) addSecret(password);
      else {
        add("SECRET", password, {
          before: "(?<=://[^/\\s:@]*:)",
          after: "(?=@)",
        });
      }
    }
    // A password in a URL would otherwise read as the start of an address.
    addMatches(
      "EMAIL",
      [emailPattern],
      text.replace(urlPassword, (url) => " ".repeat(url.length)),
    );
    for (const pattern of secretPatterns) {
      for (const match of text.matchAll(pattern)) {
        addSecret(match[1] ?? match[0]);
      }
    }
    for (const assignment of secretAssignments(text)) {
      if (isCredential(assignment)) addSecret(assignment.value);
    }
    addMatches("ID", idPatterns, text);
  }

  let compiled: ReturnType<typeof compile> | undefined;
  const placeholders = new Map<string, string>();
  const counters = new Map<Label, number>();

  function placeholderFor({ label, identity }: Identity) {
    const key = `${label} ${identity}`;
    let placeholder = placeholders.get(key);
    if (!placeholder) {
      const count = (counters.get(label) ?? 0) + 1;
      counters.set(label, count);
      placeholder = single.includes(label)
        ? `<${label}>`
        : `<${label}_${count}>`;
      placeholders.set(key, placeholder);
    }
    return placeholder;
  }

  function compile() {
    // Longest first, so that a value is not cut by one inside it.
    const sorted = [...values.values()].sort((a, b) => b.length - a.length);
    const source = sorted.map(({ pattern }) => `(${pattern})`).join("|");
    return {
      values: sorted,
      anywhere: new RegExp(source, "gi"),
      atStart: new RegExp(source, "iy"),
    };
  }

  /** The value's placeholder, with this use of it counted. */
  function use(value: Identity, replaced: Map<string, Replaced>) {
    const placeholder = placeholderFor(value);
    const entry = replaced.get(placeholder) ?? {
      placeholder,
      kind: kinds[value.label],
      count: 0,
    };
    entry.count++;
    replaced.set(placeholder, entry);
    return placeholder;
  }

  /**
   * The stretches of `text` to replace, counted in `replaced`. A value may
   * also start at one of `starts`, whatever comes before it there. Call only
   * after all of `detect`.
   */
  function matchAndCount(
    text: string,
    starts: number[],
    replaced: Map<string, Replaced>,
  ) {
    compiled ??= compile();
    const { values: sorted, anywhere, atStart } = compiled;
    const found = Array.from(text.matchAll(anywhere), (match) => ({
      match,
      start: match.index,
    }));
    for (const start of starts) {
      atStart.lastIndex = 0;
      const match = atStart.exec(text.slice(start));
      const end = start + (match?.[0].length ?? 0);
      const overlaps = found.some(
        (other) =>
          start < other.start + other.match[0].length && end > other.start,
      );
      if (match && !overlaps) found.push({ match, start });
    }
    return found
      .sort((a, b) => a.start - b.start)
      .map(({ match, start }) => {
        const value = sorted[
          match.findIndex((group, i) => i && group) - 1
        ] as Value;
        const placeholder = use(value, replaced);
        return { start, end: start + match[0].length, placeholder };
      });
  }

  /**
   * Replaces in the pieces of one text, keeping their number. A value that
   * spans pieces leaves its placeholder in the piece where it starts.
   */
  function replace(pieces: string[], replaced: Map<string, Replaced>) {
    const starts: number[] = [];
    let length = 0;
    for (const piece of pieces) {
      if (length) starts.push(length);
      length += piece.length;
    }
    const matches = matchAndCount(pieces.join(""), starts, replaced);
    let offset = 0;
    return pieces.map((piece) => {
      const from = offset;
      const to = from + piece.length;
      offset = to;
      let out = "";
      let kept = from;
      for (const { start, end, placeholder } of matches) {
        if (end <= from || start >= to) continue;
        if (start >= from) {
          out += piece.slice(kept - from, start - from) + placeholder;
        }
        kept = Math.min(end, to);
      }
      return out + piece.slice(kept - from);
    });
  }

  /** Replaces, in place, what a line's field names give away. */
  function withholdFields(
    value: unknown,
    replaced: Map<string, Replaced>,
    inLimits = false,
  ) {
    if (typeof value !== "object" || value === null) return;
    const owner = value as Record<string, unknown>;
    for (const [name, item] of Object.entries(owner)) {
      const label = fieldLabel(owner, name, inLimits);
      if (label && typeof item !== "object" && item !== "") {
        owner[name] = use({ label, identity: String(item) }, replaced);
      } else {
        withholdFields(item, replaced, inLimits || limitOwners.includes(name));
      }
    }
  }

  return { detect, replace, withholdFields };
}
