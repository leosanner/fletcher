import { useEffect, useId, useRef, useState } from "react";
import { useAppStore } from "../store";
import { Button } from "./Button";
import { Dropdown } from "./Dropdown";
import { ExampleDataMark } from "./ExampleDataMark";

/** The project and the idea a new run starts from. */
export function NewRun() {
  const runs = useAppStore((state) => state.runs);
  const selected = useAppStore((state) => state.selectedRunId);
  const startRun = useAppStore((state) => state.startRun);
  const planningModel = useAppStore((state) => state.planningModel);
  const projects = [...new Set(runs.map((run) => run.project))];
  const [project, setProject] = useState(
    () => runs.find((run) => run.id === selected)?.project ?? projects[0],
  );
  const idea = useAppStore((state) => state.idea);
  const setIdea = useAppStore((state) => state.setIdea);
  const heading = useRef<HTMLHeadingElement>(null);
  const id = useId();
  // Whatever opened the form, the keyboard goes on from the top of it.
  useEffect(() => heading.current?.focus(), []);

  return (
    <form
      aria-labelledby={`${id}-heading`}
      className="m-auto flex w-140 flex-col gap-6 py-6"
      onSubmit={(event) => {
        event.preventDefault();
        startRun(project, idea);
      }}
    >
      <h1
        ref={heading}
        id={`${id}-heading`}
        tabIndex={-1}
        // It is no action: taking the focus is not something to show.
        className="text-display outline-none"
      >
        What do you want to build?
      </h1>
      {/* The projects to choose from are invented. */}
      <div className="-mt-3 flex">
        <ExampleDataMark />
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-project`} className="text-label">
          Project
        </label>
        <Dropdown
          id={`${id}-project`}
          value={project}
          onChange={setProject}
          options={projects.map((name) => ({ value: name, label: name }))}
          className="py-2 pl-3"
          itemClassName="px-3 py-2"
        />
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-idea`} className="text-label">
          Your idea
        </label>
        <textarea
          id={`${id}-idea`}
          value={idea}
          onChange={(event) => setIdea(event.target.value)}
          className="h-40 resize-none bg-bg-raised p-3"
        />
      </div>
      <div className="flex items-center gap-4">
        <Button
          type="submit"
          variant="filled"
          className="shrink-0"
          disabled={!idea.trim()}
        >
          Start with questions
        </Button>
        <p className="text-text-muted">
          {planningModel.provider} asks until the idea is clear. Nothing is
          built yet.
        </p>
      </div>
    </form>
  );
}
