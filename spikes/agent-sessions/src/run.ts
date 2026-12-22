import {
  claudeModel,
  claudeSdkVersion,
  runClaude,
  SessionRefused,
} from "./claude.ts";
import { startRecording } from "./recorder.ts";
import { freshSampleCopy } from "./sample-copy.ts";
import { type Scenario, scenarios } from "./scenarios.ts";

const providers = {
  claude: { model: claudeModel, sdkVersion: claudeSdkVersion, run: runClaude },
};

const [providerName = "", scenario = ""] = process.argv.slice(2);
if (
  !Object.hasOwn(providers, providerName) ||
  !Object.hasOwn(scenarios, scenario)
) {
  console.error(
    `Usage: pnpm spike <${Object.keys(providers).join("|")}> <${Object.keys(scenarios).join("|")}>`,
  );
  process.exit(2);
}
const provider = providers[providerName as keyof typeof providers];

const copy = freshSampleCopy();
const recording = startRecording({
  provider: providerName,
  scenario,
  model: provider.model,
  sdkVersion: provider.sdkVersion,
});
console.log(`Working in ${copy}`);
console.log(`Recording to ${recording.path}`);

try {
  const { succeeded } = await provider.run(
    scenarios[scenario as Scenario],
    copy,
    recording.record,
  );
  console.log(succeeded ? "Session succeeded." : "Session ended in an error.");
  process.exitCode = succeeded ? 0 : 1;
} catch (error) {
  if (!(error instanceof SessionRefused)) throw error;
  console.error(
    [
      `Stopped: ${error.message}.`,
      "Nothing else was tried: no API key and no other model.",
      "Developer, how should this proceed?",
    ].join("\n"),
  );
  process.exitCode = 1;
}
