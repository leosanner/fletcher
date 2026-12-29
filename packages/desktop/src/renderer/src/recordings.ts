// The spike's recordings, bundled when the app is built from where they are.
import {
  type Model,
  type Recording,
  type RecordingName,
  readRecording,
} from "@fletcher/core";

const files = import.meta.glob<string>(
  "../../../../../docs/research/agent-sessions/recordings/{claude,codex}/*.jsonl",
  { query: "?raw", import: "default", eager: true },
);

const providers: Record<string, Model["provider"]> = {
  claude: "Claude",
  codex: "Codex",
};

export const recordings = new Map<RecordingName, Recording>(
  Object.entries(files).map(([path, jsonl]) => {
    const [folder, file] = path.split("/").slice(-2);
    const name = `${folder}/${file.replace(".jsonl", "")}` as RecordingName;
    return [name, readRecording(providers[folder], jsonl)];
  }),
);
