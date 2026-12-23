import { z } from "zod";
import { type Fields, fields, isObject } from "./json.ts";

// The report: the parts computed from the recordings, where data a provider
// does not supply is "missing" and nothing is estimated, and the parts judged
// by hand, which have to cite them.

const missing = z.literal("missing");
const orMissing = <T extends z.ZodType>(schema: T) =>
  z.union([schema, missing]);

const count = z.number().int().nonnegative();
/** Under the provider's own names, which do not count the same things. */
const tokenUsage = z.record(z.string(), count);
const outcome = z.enum([
  "succeeded",
  "failed",
  "interrupted",
  "stopped",
  "unfinished",
]);
const providerName = z.enum(["claude", "codex"]);

const environmentOfProvider = z.strictObject({
  sdkVersions: z.array(z.string()),
  agentVersions: orMissing(z.array(z.string())),
  modelsRequested: z.array(z.string()),
  modelsUsed: orMissing(z.array(z.string())),
});

// The judged parts are written by hand, into the report, and cite the lines of
// the recordings that back them.
const evidence = z.strictObject({
  recording: z.string(),
  /** Counted from 1. */
  line: z.number().int().positive(),
});
const capabilityName = z.enum([
  "login",
  "continue",
  "permission request",
  "interrupt",
  "subagents",
  "token usage",
  "streaming",
]);
const capability = z
  .strictObject({
    provider: providerName,
    capability: capabilityName,
    status: z.enum(["supported", "partial", "unsupported", "untested"]),
    note: z.string().min(1, "a judgment needs a note"),
    evidence: z.array(evidence),
  })
  .refine((c) => c.status === "untested" || c.evidence.length > 0, {
    path: ["evidence"],
    message: "only what is untested can go without evidence",
  });
const difference = z.strictObject({
  topic: z.string(),
  claude: z.string(),
  codex: z.string(),
  impact: z.string(),
  evidence: z.array(evidence).min(1, "a difference needs evidence"),
});
/** Every capability of both providers, each judged once. */
const capabilities = z.array(capability).superRefine((judged, context) => {
  for (const provider of providerName.options) {
    for (const name of capabilityName.options) {
      const times = judged.filter(
        (c) => c.provider === provider && c.capability === name,
      ).length;
      if (times !== 1) {
        context.addIssue({
          code: "custom",
          message: `${provider} ${name} is judged ${times} times, not once`,
        });
      }
    }
  }
});
const judgedShape = {
  capabilities: capabilities.optional(),
  differences: z.array(difference).min(1).optional(),
};
/** What was judged in an earlier report; the rest of it is computed again. */
const judgedSchema = z
  .object(judgedShape)
  .refine((j) => !j.capabilities === !j.differences, {
    message: "capabilities and differences are judged together",
  });

export const reportSchema = z.strictObject({
  ...judgedShape,
  environment: z.strictObject({
    recordedOn: z.array(z.iso.date()),
    operatingSystem: z.strictObject({
      platform: z.string(),
      release: z.string(),
      arch: z.string(),
    }),
    node: z.array(z.string()),
    electron: z.array(z.string()),
    providers: z.partialRecord(providerName, environmentOfProvider),
  }),
  scenarios: z.array(
    z.strictObject({
      provider: providerName,
      scenario: z.string(),
      host: z.enum(["node", "electron"]),
      recording: z.string(),
      modelRequested: orMissing(z.string()),
      modelsUsed: orMissing(z.array(z.string())),
      /** The first turn that did not succeed, or success. */
      outcome,
      /** From each turn's first event to its end, without the time between. */
      durationMs: orMissing(count),
      tokenUsage: orMissing(tokenUsage),
      turns: z.array(
        z.strictObject({
          outcome,
          durationMs: orMissing(count),
          tokenUsage: orMissing(tokenUsage),
        }),
      ),
      eventCounts: z.record(z.string(), count),
      notes: z.array(z.string()),
    }),
  ),
  redactions: z.array(
    z.strictObject({
      file: z.string(),
      replaced: z.string(),
      kind: z.string(),
      count,
    }),
  ),
});

export type Report = z.infer<typeof reportSchema>;
type Scenario = Report["scenarios"][number];
type Usage = z.infer<typeof tokenUsage>;
type Provider = z.infer<typeof providerName>;

export type RawOutput = {
  /** Relative to the raw folder, such as `claude/fix-bug.jsonl`. */
  path: string;
  lines: unknown[];
};

/** Where the redacted copy of a raw file goes, among the results. */
export const publishedPath = (path: string) => `recordings/${path}`;

const unique = (values: unknown[]) =>
  [...new Set(values.filter((v): v is string => typeof v === "string"))].sort();

const orNone = (values: string[]) => (values.length ? values : "missing");

function sum(usages: (Usage | "missing")[]): Usage | "missing" {
  const total: Usage = {};
  for (const usage of usages) {
    if (usage === "missing") return "missing";
    for (const [name, value] of Object.entries(usage)) {
      total[name] = (total[name] ?? 0) + value;
    }
  }
  return usages.length ? total : "missing";
}

const eventsOf = (lines: Fields[]) =>
  lines
    .filter((line) => isObject(line.event))
    .map((line) => fields(line.event));
const notesOf = (lines: Fields[], type: string) =>
  lines.map((line) => fields(line.host)).filter((host) => host.type === type);

function eventType(event: Fields) {
  return [
    event.type,
    event.subtype,
    fields(event.item).type,
    fields(event.event).type,
  ]
    .filter((part) => typeof part === "string")
    .join("/");
}

/** The lines of each turn: the spike notes where it continued a session. */
function turnsOf(lines: Fields[]) {
  const turns: Fields[][] = [[]];
  for (const line of lines) {
    if (fields(line.host).type === "continue") turns.push([]);
    else turns.at(-1)?.push(line);
  }
  return turns;
}

// What the spike looked at afterwards is not part of the turn.
const afterTheTurn = ["looked_for", "saved_settings"];

function duration(turn: Fields[]): number | "missing" {
  const lines = turn.filter(
    (line) => !afterTheTurn.includes(fields(line.host).type as string),
  );
  if (!lines.some((line) => line.event)) return "missing";
  const time = (line?: Fields) => Date.parse(line?.receivedAt as string);
  return time(lines.at(-1)) - time(lines[0]);
}

function turnOutcome(turn: Fields[]): Scenario["outcome"] {
  const events = eventsOf(turn);
  const result = events.findLast((event) => event.type === "result");
  const codexEnd = events.findLast(
    (event) => event.type === "turn.completed" || event.type === "turn.failed",
  );
  const succeeded = result
    ? result.subtype === "success" && !result.is_error
    : codexEnd?.type === "turn.completed";
  if (succeeded) return "succeeded";
  if (notesOf(turn, "interrupt_sent").length) return "interrupted";
  if (notesOf(turn, "stopped").length || notesOf(turn, "timeout").length) {
    return "stopped";
  }
  return result || codexEnd ? "failed" : "unfinished";
}

const claudeTokens = [
  "inputTokens",
  "outputTokens",
  "cacheReadInputTokens",
  "cacheCreationInputTokens",
  "thinkingTokens",
];

// Per result and per model, side tasks and subagents included. `modelUsage`
// is the whole session's so far, and `usage` leaves subagents out.
const claudeModelUsage = (event: Fields) => event.model_usage_since_last_result;

function claudeUsage(turn: Fields[]): Usage | "missing" {
  const results = eventsOf(turn).filter((event) => event.type === "result");
  if (!results.length || !results.every((r) => isObject(claudeModelUsage(r)))) {
    return "missing";
  }
  const models = results.flatMap((r) =>
    Object.values(fields(claudeModelUsage(r))).map(fields),
  );
  return Object.fromEntries(
    claudeTokens.map((name) => [
      name,
      models.reduce((total, model) => total + Number(model[name] ?? 0), 0),
    ]),
  );
}

/** The session's total so far, as Codex reports it at the end of a turn. */
function codexRunningTotal(turn: Fields[]): Usage | "missing" {
  const completed = eventsOf(turn).findLast(
    (event) => event.type === "turn.completed",
  );
  const usage = tokenUsage.safeParse(completed?.usage);
  return usage.success ? usage.data : "missing";
}

/** Claude reports each turn's own usage. */
function claudeUsageOf(turns: Fields[][]) {
  const each = turns.map(claudeUsage);
  return { each, total: sum(each) };
}

/** Codex reports the session's total, so a turn's share is what it added. */
function codexUsageOf(turns: Fields[][]) {
  const totals = turns.map(codexRunningTotal);
  const each = totals.map((total, index) => {
    const before = totals.slice(0, index);
    // Without every earlier total, this turn's share cannot be told apart.
    if (total === "missing" || before.includes("missing")) return "missing";
    const previous = (before.at(-1) ?? {}) as Usage;
    return Object.fromEntries(
      Object.entries(total).map(([name, value]) => [
        name,
        value - (previous[name] ?? 0),
      ]),
    );
  });
  return { each, total: totals.at(-1) ?? "missing" };
}

const claudeModels = (lines: Fields[]) =>
  unique(
    eventsOf(lines).flatMap((event) =>
      Object.keys(fields(claudeModelUsage(event))),
    ),
  );

// Codex's events name no model; its saved session does. A turn that did not
// complete does not show that the model ran.
function codexModels(lines: Fields[]) {
  if (!eventsOf(lines).some((event) => event.type === "turn.completed")) {
    return [];
  }
  return unique(
    notesOf(lines, "saved_settings").flatMap((note) =>
      Array.isArray(note.turns)
        ? note.turns.map((turn) => fields(turn).model)
        : [],
    ),
  );
}

function codexNotes(lines: Fields[]) {
  const usedSubagent = eventsOf(lines).some(
    (event) => fields(event.item).type === "sub_agent_activity",
  );
  return usedSubagent ? ["The token usage leaves out the subagents'."] : [];
}

/** What is computed differently for each provider. */
const byProvider = {
  claude: { usage: claudeUsageOf, models: claudeModels, notes: () => [] },
  codex: { usage: codexUsageOf, models: codexModels, notes: codexNotes },
};

const recordingPath = /^(claude|codex)\/(.+?)(\.electron)?\.jsonl$/;

function scenario(
  { path, lines }: RawOutput,
  meta: Fields,
): Scenario | undefined {
  const match = recordingPath.exec(path);
  if (!match) return;
  const provider = match[1] as Provider;
  const recorded = lines.map(fields);
  const turns = turnsOf(recorded);
  const usage = byProvider[provider].usage(turns);
  const summaries = turns.map((turn, index) => ({
    outcome: turnOutcome(turn),
    durationMs: duration(turn),
    tokenUsage: usage.each[index] ?? "missing",
  }));
  const durations = summaries.map((turn) => turn.durationMs);

  const eventCounts: Record<string, number> = {};
  for (const event of eventsOf(recorded)) {
    const type = eventType(event);
    eventCounts[type] = (eventCounts[type] ?? 0) + 1;
  }

  return {
    provider,
    scenario: match[2] as string,
    host: match[3] ? "electron" : "node",
    recording: publishedPath(path),
    modelRequested:
      typeof meta.model === "string" ? meta.model : ("missing" as const),
    modelsUsed: orNone(byProvider[provider].models(recorded)),
    outcome:
      summaries.find((turn) => turn.outcome !== "succeeded")?.outcome ??
      "succeeded",
    durationMs: durations.every((ms) => typeof ms === "number")
      ? durations.reduce((total, ms) => total + ms, 0)
      : "missing",
    tokenUsage: usage.total,
    turns: summaries,
    eventCounts,
    notes: byProvider[provider].notes(recorded),
  };
}

/** Throws unless every judgment cites a line that is among the recordings. */
function checkCitations(
  { capabilities = [], differences = [] }: z.infer<typeof judgedSchema>,
  recorded: RawOutput[],
) {
  const lengths = new Map(
    recorded
      .filter(({ path }) => path.endsWith(".jsonl"))
      .map(({ path, lines }) => [publishedPath(path), lines.length]),
  );
  const unresolved = [...capabilities, ...differences]
    .flatMap((judgment) => judgment.evidence)
    .filter(({ recording, line }) => line > (lengths.get(recording) ?? 0))
    .map(({ recording, line }) => `${recording}:${line}`);
  if (unresolved.length) {
    throw new Error(
      `The report cites what is not there: ${unresolved.join(", ")}`,
    );
  }
}

export function buildReport(
  recorded: RawOutput[],
  operatingSystem: Report["environment"]["operatingSystem"],
  redactions: Report["redactions"],
  previous: unknown = {},
): Report {
  const metas = new Map(
    recorded
      .filter(({ path }) => path.endsWith(".meta.json"))
      .map(({ path, lines }) => [
        path.replace(/\.meta\.json$/, ".jsonl"),
        fields(lines[0]),
      ]),
  );
  const scenarios = recorded.flatMap(
    (recording) => scenario(recording, metas.get(recording.path) ?? {}) ?? [],
  );

  const allMetas = [...metas.values()];
  const providers: Report["environment"]["providers"] = {};
  for (const name of providerName.options) {
    const own = allMetas.filter((meta) => meta.provider === name);
    const recordings = recorded.filter(({ path }) =>
      path.startsWith(`${name}/`),
    );
    if (!recordings.length) continue;
    const initVersions = recordings.flatMap(({ lines }) =>
      eventsOf(lines.map(fields)).map((event) => event.claude_code_version),
    );
    providers[name] = {
      sdkVersions: unique(own.map((meta) => meta.sdkVersion)),
      agentVersions: orNone(
        unique([...own.map((meta) => meta.cliVersion), ...initVersions]),
      ),
      modelsRequested: unique(own.map((meta) => meta.model)),
      modelsUsed: orNone(
        unique(
          recordings.flatMap(({ lines }) =>
            byProvider[name].models(lines.map(fields)),
          ),
        ),
      ),
    };
  }

  const judged = judgedSchema.parse(previous);
  checkCitations(judged, recorded);

  // Parsed, so that a report that does not match its schema is never written.
  return reportSchema.parse({
    ...judged,
    environment: {
      recordedOn: unique(
        allMetas.map((meta) => String(meta.startedAt ?? "").slice(0, 10) || 0),
      ),
      operatingSystem,
      node: unique(allMetas.map((meta) => meta.node)),
      electron: unique(allMetas.map((meta) => meta.electron)),
      providers,
    },
    scenarios,
    redactions,
  });
}
