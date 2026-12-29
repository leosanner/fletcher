import { useAppStore } from "../../store";
import { Button } from "../Button";

export function StopRunButton({
  runId,
  className,
}: {
  runId: string;
  className?: string;
}) {
  const stopRun = useAppStore((state) => state.stopRun);

  return (
    <Button
      variant="outlined"
      className={className}
      onClick={() => stopRun(runId)}
    >
      Stop run
    </Button>
  );
}
