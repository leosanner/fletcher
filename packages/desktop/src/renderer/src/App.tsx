import { useEffect } from "react";
import { FirstOpen } from "./components/FirstOpen";
import { NewRun } from "./components/NewRun";
import { Sidebar } from "./components/Sidebar";
import { TopBar } from "./components/TopBar";
import { WorkArea } from "./components/WorkArea";
import { useAppStore } from "./store";

export function App() {
  const run = useAppStore((state) =>
    state.runs.find((candidate) => candidate.id === state.selectedRunId),
  );

  const newRunOpen = useAppStore((state) => state.newRunOpen);
  const tick = useAppStore((state) => state.tick);
  const moving = useAppStore((state) => state.movingRuns.length > 0);
  useEffect(() => {
    if (!moving) return;
    const clock = setInterval(tick, 1000);
    return () => clearInterval(clock);
  }, [moving, tick]);

  // The form for a new run takes the place of the selected run.
  const shown = newRunOpen ? undefined : run;

  return (
    <div className="flex h-screen">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        {shown && <TopBar run={shown} />}
        <main className="flex min-h-0 flex-1 flex-col overflow-auto">
          {/* Each run starts from its own view of the canvas. */}
          {newRunOpen && <NewRun />}
          {shown && <WorkArea key={shown.id} run={shown} />}
          {!run && <FirstOpen />}
        </main>
      </div>
    </div>
  );
}
