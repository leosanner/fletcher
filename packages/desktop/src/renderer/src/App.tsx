import { FirstOpen } from "./components/FirstOpen";
import { Sidebar } from "./components/Sidebar";
import { TopBar } from "./components/TopBar";
import { WorkArea } from "./components/WorkArea";
import { useAppStore } from "./store";

export function App() {
  const run = useAppStore((state) =>
    state.runs.find((candidate) => candidate.id === state.selectedRunId),
  );

  return (
    <div className="flex h-screen">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        {run && <TopBar run={run} />}
        <main className="flex min-h-0 flex-1 flex-col overflow-auto">
          {/* Each run starts from its own view of the canvas. */}
          {run ? <WorkArea key={run.id} run={run} /> : <FirstOpen />}
        </main>
      </div>
    </div>
  );
}
