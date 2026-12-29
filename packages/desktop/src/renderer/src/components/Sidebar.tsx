import { productName, type Run, runActivity } from "@fletcher/core";
import logo from "../assets/logo.svg";
import { useAppStore } from "../store";
import { Button } from "./Button";
import { StatusMark } from "./StatusMark";
import { statusWords } from "./status";

export function Sidebar() {
  const projectOpen = useAppStore((state) => state.selectedRunId !== null);
  const collapsed = useAppStore((state) => state.sidebarCollapsed);
  const openRepository = useAppStore((state) => state.openRepository);
  const toggleSidebar = useAppStore((state) => state.toggleSidebar);
  const openNewRun = useAppStore((state) => state.openNewRun);

  return (
    <aside
      className={`flex shrink-0 flex-col gap-4 border-border-hairline border-r pt-4.5 pb-4 ${
        collapsed ? "w-12 items-center px-2" : "w-50 px-3"
      }`}
    >
      <div
        className={`flex items-center gap-2 ${collapsed ? "flex-col" : "pl-2"}`}
      >
        <img src={logo} alt="" width={18} height={18} />
        {!collapsed && <span className="text-title">{productName}</span>}
        {/* There is nothing to make room for until a project is open. */}
        {projectOpen && (
          <Button
            variant="text"
            className={collapsed ? "px-1.5" : "ml-auto px-1.5"}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            onClick={toggleSidebar}
          >
            {collapsed ? "›" : "‹"}
          </Button>
        )}
      </div>
      {!collapsed && (
        <>
          <nav
            aria-label="Runs"
            // The margin and padding keep focus outlines inside the scrolling list.
            className="-m-0.75 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-0.75"
          >
            {projectOpen && <Projects />}
          </nav>
          {projectOpen && (
            <Button variant="outlined" onClick={openNewRun}>
              New run
            </Button>
          )}
          <Button variant="text" onClick={openRepository}>
            Open repository
          </Button>
        </>
      )}
    </aside>
  );
}

function Projects() {
  const runs = useAppStore((state) => state.runs);
  const projects = [...new Set(runs.map((run) => run.project))];

  return projects.map((project) => (
    <section key={project} className="flex flex-col gap-0.5">
      <h2 className="pb-1 pl-2 font-mono text-mono-small text-text-muted">
        {project}
      </h2>
      <ul aria-label={project} className="flex flex-col gap-0.5">
        {runs
          .filter((run) => run.project === project)
          .map((run) => (
            <li key={run.id}>
              <RunLink run={run} />
            </li>
          ))}
      </ul>
    </section>
  ));
}

function RunLink({ run }: { run: Run }) {
  const selected = useAppStore(
    (state) => !state.newRunOpen && state.selectedRunId === run.id,
  );
  const selectRun = useAppStore((state) => state.selectRun);
  const activity = runActivity(run);

  return (
    <button
      type="button"
      aria-current={selected}
      // The design marks a run with a color alone; hovering gives the word.
      title={activity === "idle" ? undefined : statusWords[activity]}
      onClick={() => selectRun(run.id)}
      className={`flex w-full items-center gap-2 px-2 py-1.5 text-left ${
        selected ? "bg-bg-raised text-text-primary" : "text-text-muted"
      }`}
    >
      <span className="mr-auto truncate">{run.title}</span>
      {activity !== "idle" && (
        <>
          <span className="sr-only">{statusWords[activity]}</span>
          <StatusMark status={activity} />
        </>
      )}
    </button>
  );
}
