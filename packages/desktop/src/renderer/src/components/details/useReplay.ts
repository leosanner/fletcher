import { nextArrival, type Recording } from "@fletcher/core";
import { useEffect, useState } from "react";
import { useAppStore } from "../../store";

/**
 * How many milliseconds of a session have passed, moving on as each of its
 * lines arrives, at the pace they were recorded.
 */
export function useReplay(key: string, recording: Recording) {
  const start = useAppStore((state) => state.replayStarts[key]);
  const startReplay = useAppStore((state) => state.startReplay);
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => startReplay(key), [key, startReplay]);

  useEffect(() => {
    if (start === undefined) return;
    let timer: ReturnType<typeof setTimeout>;
    // Each arrival sets the next timer itself, without waiting for a render.
    const arrive = () => {
      const passed = Date.now() - start;
      setElapsed(passed);
      const next = nextArrival(recording, passed);
      if (next !== undefined) timer = setTimeout(arrive, next - passed);
    };
    arrive();
    return () => clearTimeout(timer);
  }, [start, recording]);

  return elapsed;
}
