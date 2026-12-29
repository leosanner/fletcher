import * as Select from "@radix-ui/react-select";
import { useEffect, useId, useRef, useState } from "react";
import arrow from "../assets/dropdown-arrow.svg";
import { planningModel, useAppStore } from "../store";
import { Button } from "./Button";

/** The project and the idea a new run starts from. */
export function NewRun() {
  const runs = useAppStore((state) => state.runs);
  const selected = useAppStore((state) => state.selectedRunId);
  const startRun = useAppStore((state) => state.startRun);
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
      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-project`} className="text-label">
          Project
        </label>
        <Select.Root value={project} onValueChange={setProject}>
          <Select.Trigger
            id={`${id}-project`}
            className="flex cursor-pointer items-center justify-between bg-bg-raised py-2 pr-2.5 pl-3 text-left"
          >
            <Select.Value />
            <Select.Icon asChild>
              <img src={arrow} alt="" width={10} height={10} />
            </Select.Icon>
          </Select.Trigger>
          <Select.Portal>
            <Select.Content
              position="popper"
              className="w-(--radix-select-trigger-width) border border-border-muted bg-bg-raised"
            >
              <Select.Viewport>
                {projects.map((name) => (
                  <Select.Item
                    key={name}
                    value={name}
                    className="cursor-pointer px-3 py-2 data-highlighted:bg-border-hairline"
                  >
                    <Select.ItemText>{name}</Select.ItemText>
                  </Select.Item>
                ))}
              </Select.Viewport>
            </Select.Content>
          </Select.Portal>
        </Select.Root>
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
