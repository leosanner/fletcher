import { claudeModel, claudeSdkVersion, runClaude } from "./claude.ts";
import {
  codexCliVersion,
  codexModel,
  codexSdkVersion,
  runCodex,
} from "./codex.ts";
import { startRecording } from "./recorder.ts";
import { runTurns } from "./run-turns.ts";
import { freshSampleCopy } from "./sample-copy.ts";
import { type Scenario, type ScenarioName, scenarios } from "./scenarios.ts";
import { type Provider, SessionRefused } from "./session.ts";

const providers = {
  claude: { model: claudeModel, sdkVersion: claudeSdkVersion, run: runClaude },
  codex: {
    model: codexModel,
    sdkVersion: codexSdkVersion,
    cliVersion: codexCliVersion,
    run: runCodex,
    unsupported: ["followUp", "interruptAfterMs", "model"],
  },
} satisfies Record<string, Provider>;

const isProvider = (name: string): name is keyof typeof providers =>
  Object.hasOwn(providers, name);
const isScenario = (name: string): name is ScenarioName =>
  Object.hasOwn(scenarios, name);

/** Runs the provider and scenario named by `args`, returning the exit code. */
export async function runScenario(args: string[]): Promise<number> {
  const [providerName = "", scenario = ""] = args;
  if (!isProvider(providerName) || !isScenario(scenario)) {
    console.error(
      `Usage: pnpm <spike|spike:electron> <${Object.keys(providers).join("|")}> <${Object.keys(scenarios).join("|")}>`,
    );
    return 2;
  }
  const provider: Provider = providers[providerName];
  const asked: Scenario = scenarios[scenario];
  const unsupported = provider.unsupported?.filter(
    (part) => asked[part] !== undefined,
  );
  if (unsupported?.length) {
    console.error(
      `The ${providerName} runner cannot run "${scenario}" yet: it does not support ${unsupported.join(", ")}.`,
    );
    return 2;
  }

  const copy = freshSampleCopy();
  const recording = startRecording({
    provider: providerName,
    scenario,
    model: asked.model ?? provider.model,
    sdkVersion: provider.sdkVersion,
    cliVersion: provider.cliVersion,
  });
  console.log(`Working in ${copy}`);
  console.log(`Recording to ${recording.path}`);

  try {
    const problem = await runTurns(provider.run, asked, copy, recording);
    console.log(problem ?? "The scenario ran as expected.");
    return problem ? 1 : 0;
  } catch (error) {
    if (!(error instanceof SessionRefused)) throw error;
    console.error(
      [
        `Stopped: ${error.message}.`,
        "Nothing else was tried: no API key and no other model.",
        "Developer, how should this proceed?",
      ].join("\n"),
    );
    return 1;
  }
}
