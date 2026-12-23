import { claudeModel, claudeSdkVersion, runClaude } from "./claude.ts";
import {
  codexCliVersion,
  codexModel,
  codexSdkVersion,
  runCodex,
} from "./codex.ts";
import { startRecording } from "./recorder.ts";
import { freshSampleCopy } from "./sample-copy.ts";
import { type Scenario, scenarios } from "./scenarios.ts";
import { type Provider, SessionRefused } from "./session.ts";

const providers = {
  claude: { model: claudeModel, sdkVersion: claudeSdkVersion, run: runClaude },
  codex: {
    model: codexModel,
    sdkVersion: codexSdkVersion,
    cliVersion: codexCliVersion,
    run: runCodex,
  },
};

const isProvider = (name: string): name is keyof typeof providers =>
  Object.hasOwn(providers, name);
const isScenario = (name: string): name is Scenario =>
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

  const copy = freshSampleCopy();
  const recording = startRecording({
    provider: providerName,
    scenario,
    model: provider.model,
    sdkVersion: provider.sdkVersion,
    cliVersion: provider.cliVersion,
  });
  console.log(`Working in ${copy}`);
  console.log(`Recording to ${recording.path}`);

  try {
    const { succeeded } = await provider.run(
      scenarios[scenario],
      copy,
      recording.record,
    );
    console.log(
      succeeded ? "Session succeeded." : "Session ended in an error.",
    );
    return succeeded ? 0 : 1;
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
