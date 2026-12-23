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

type Value = {
  label: Label;
  /** What the placeholder stands for: forms of one value share it. */
  identity: string;
  pattern: string;
  length: number;
};

export type Replaced = { placeholder: string; kind: string; count: number };

const escapePattern = (text: string) =>
  text.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");

/** How Claude Code writes a path into the name of a directory. */
const mangle = (path: string) => path.replace(/[^A-Za-z0-9]/g, "-");

const secretName = /KEY|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL|_PASS$/i;

const secretKey =
  /(api[_-]?key|secret|password|passwd|authorization|cookie|credentials?|(^|[_-]|access|refresh|auth|session|id)token)$/i;

const idKey =
  /^((chatgpt_)?(account|organi[sz]ation|org|user)_?(id|uuid)|(organi[sz]ation|org)_?name)$/i;

// Each captures the secret in its first group, or is the secret as a whole.
const secretPatterns = [
  /(?<![A-Za-z0-9])sk-[A-Za-z0-9_-]{16,}/g,
  /(?<![A-Za-z0-9])(gh[pousr]|github_pat|glpat|npm|hf|napi|vcp|whsec|[rs]k_live|[rs]k_test)[_-][A-Za-z0-9_-]{16,}/g,
  /(?<![A-Za-z0-9])(AKIA|ASIA)[A-Z0-9]{16}(?![A-Za-z0-9])/g,
  /(?<![A-Za-z0-9])AIza[A-Za-z0-9_-]{30,}/g,
  /(?<![A-Za-z0-9])xox[abprs]-[A-Za-z0-9-]{10,}/g,
  /(?<![A-Za-z0-9])eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  /Bearer\s+((?=[A-Za-z._~+/=-]*\d)[A-Za-z0-9._~+/=-]{8,})/g,
  // `NAME=value` and `NAME: value`, as environments and config files have them.
  /[A-Z0-9_]*(?:KEY|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIALS?)[A-Z0-9_]*(?:=|: )["']?([^\s"'`;$<(){}[\]]{6,})/g,
  /(?:api[_-]?key|password|client[_-]?secret|access[_-]?token)["']?\s*[:=]\s*["']([^"'\s<$]{6,})["']/gi,
];

const urlPassword = /[a-z][a-z0-9+.-]*:\/\/[^/\s:@"']*:([^@\s/"'<]+)@/gi;

const emailPattern =
  /(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;

const idPatterns = [
  /(?<![A-Za-z0-9])(?:org|user)-[A-Za-z0-9]{20,}/g,
  /(?:account|organi[sz]ation|org)[_-]?(?:id|uuid)["']?\s*[:=]\s*["']?([A-Za-z0-9_-]{6,})/gi,
];

// The system's temporary directory is different for every user.
const temporaryPatterns = [
  /(?:\/private)?\/var\/folders\/[A-Za-z0-9_+-]{2}\/[A-Za-z0-9_+-]+(?:\/[TC0](?![A-Za-z0-9_]))?/g,
  /(?<=-)(?:private-)?var-folders-[A-Za-z0-9]{2}-[A-Za-z0-9-]+?-T(?![A-Za-z0-9])/g,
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
  for (const [name, value] of Object.entries(machine.env)) {
    if (secretName.test(name) && value && value.length >= 6) {
      if (!value.startsWith("/")) add("SECRET", value);
    }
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
    if (key !== undefined && text.length >= 6 && text !== "none") {
      if (secretKey.test(key)) add("SECRET", text);
      if (idKey.test(key)) add("ID", text);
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
    // A password in a URL would otherwise read as the start of an address.
    addMatches("SECRET", [urlPassword], text);
    addMatches(
      "EMAIL",
      [emailPattern],
      text.replace(urlPassword, (url) => " ".repeat(url.length)),
    );
    addMatches("SECRET", secretPatterns, text);
    addMatches("ID", idPatterns, text);
  }

  let compiled: { pattern: RegExp; values: Value[] } | undefined;
  const placeholders = new Map<string, string>();
  const counters = new Map<Label, number>();

  function placeholderFor({ label, identity }: Value) {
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

  /** The stretches of `text` to replace. Call only after all of `detect`. */
  function find(text: string, replaced: Map<string, Replaced>) {
    if (!compiled) {
      // Longest first, so that a value is not cut by one inside it.
      const sorted = [...values.values()].sort((a, b) => b.length - a.length);
      compiled = {
        values: sorted,
        pattern: new RegExp(
          sorted.map(({ pattern }) => `(${pattern})`).join("|"),
          "gi",
        ),
      };
    }
    const { pattern, values: sorted } = compiled;
    return Array.from(text.matchAll(pattern), (match) => {
      const value = sorted[match.findIndex((group, i) => i && group) - 1];
      const placeholder = placeholderFor(value as Value);
      const entry = replaced.get(placeholder) ?? {
        placeholder,
        kind: kinds[(value as Value).label],
        count: 0,
      };
      entry.count++;
      replaced.set(placeholder, entry);
      return {
        start: match.index,
        end: match.index + match[0].length,
        placeholder,
      };
    });
  }

  /**
   * Replaces in the pieces of one text, keeping their number. A value that
   * spans pieces leaves its placeholder in the piece where it starts.
   */
  function replace(pieces: string[], replaced: Map<string, Replaced>) {
    const matches = find(pieces.join(""), replaced);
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

  return { detect, replace };
}
