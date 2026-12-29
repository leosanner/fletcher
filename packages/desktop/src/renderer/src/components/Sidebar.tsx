import { productName, type Run, runActivity } from "@fletcher/core";
import logo from "../assets/logo.svg";
import { useAppStore } from "../store";
import { Button } from "./Button";
import { StatusMark } from "./StatusMark";

const activityWords = { waiting: "Waiting for you", running: "Running" };

export function Sidebar() {
  const projectOpen = useAppStore((state) => state.projectOpen);
  const collapsed = useAppStore((state) => state.sidebarCollapsed);
  const openRepository = useAppStore((state) => state.openRepository);
  const toggleSidebar = useAppStore((state) => state.toggleSidebar);

  return (
    <aside
      className={`flex shrink-0 flex-col gap-[16px] border-border-hairline border-r pt-[18px] pb-[16px] ${
        collapsed ? "w-[48px] items-center px-[8px]" : "w-[200px] px-[12px]"
      }`}
    >
      <div
        className={`flex items-center gap-[8px] ${collapsed ? "flex-col" : "pl-[8px]"}`}
      >
        <img src={logo} alt="" width={18} height={18} />
        {!collapsed && <span className="text-title">{productName}</span>}
        {/* There is nothing to make room for until a project is open. */}
        {projectOpen && (
          <Button
            variant="text"
            className={collapsed ? "px-[6px]" : "ml-auto px-[6px]"}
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
            className="-m-[3px] flex min-h-0 flex-1 flex-col gap-[16px] overflow-y-auto p-[3px]"
          >
            {projectOpen && <Projects />}
          </nav>
          {/* Starting a run has no screen yet. */}
          {projectOpen && (
            <Button variant="outlined" disabled>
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
    <section key={project} className="flex flex-col gap-[2px]">
      <h2 className="pb-[4px] pl-[8px] font-mono text-mono-small text-text-muted">
        {project}
      </h2>
      <ul aria-label={project} className="flex flex-col gap-[2px]">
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
  const selected = useAppStore((state) => state.selectedRunId === run.id);
  const selectRun = useAppStore((state) => state.selectRun);
  const activity = runActivity(run);

  return (
    <button
      type="button"
      aria-current={selected}
      onClick={() => selectRun(run.id)}
      className={`flex w-full items-center gap-[8px] px-[8px] py-[6px] text-left ${
        selected ? "bg-bg-raised text-text-primary" : "text-text-muted"
      }`}
    >
      <span className="mr-auto truncate">{run.title}</span>
      {activity !== "idle" && (
        <>
          <span className="sr-only">{activityWords[activity]}</span>
          <StatusMark status={activity} />
        </>
      )}
    </button>
  );
}
