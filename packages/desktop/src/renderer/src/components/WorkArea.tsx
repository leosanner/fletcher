import type { Run } from "@fletcher/core";
import { useEffect, useRef } from "react";
import { useAppStore } from "../store";
import { Canvas } from "./Canvas";
import { DetailsPanel } from "./details/DetailsPanel";

/** The canvas of a run, with the details of what is selected beside it. */
export function WorkArea({ run }: { run: Run }) {
  const canvas = useRef<HTMLElement>(null);
  const selection = useAppStore((state) => state.selection);
  const closeDetails = useAppStore((state) => state.closeDetails);
  const focusCanvas = useAppStore((state) => state.focusCanvas);
  const canvasFocused = useAppStore((state) => state.canvasFocused);
  useEffect(() => {
    if (!focusCanvas) return;
    canvas.current?.focus();
    canvasFocused();
  }, [focusCanvas, canvasFocused]);

  return (
    <div className="flex min-h-0 flex-1">
      <Canvas run={run} ref={canvas} />
      {selection && (
        <DetailsPanel
          run={run}
          selection={selection}
          onClose={() => {
            closeDetails();
            canvas.current?.focus();
          }}
        />
      )}
    </div>
  );
}
