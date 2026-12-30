import { type ReactNode, useState } from "react";
import { Button } from "../Button";
import { nothingOnGitHub } from "./github";

/** A button for GitHub, which says instead why the app is not left. */
export function OpenOnGitHub({
  variant,
  className,
  beside,
}: Pick<Parameters<typeof Button>[0], "variant" | "className"> & {
  /** What stands in a row with it, and says its own notice in its place. */
  beside?: (say: (notice: string) => void) => ReactNode;
}) {
  const [notice, setNotice] = useState("");
  const button = (
    <Button
      variant={variant}
      className={className}
      onClick={() => setNotice(nothingOnGitHub)}
    >
      Open on GitHub
    </Button>
  );

  return (
    <>
      {beside ? (
        <div className="flex gap-2">
          {button}
          {beside(setNotice)}
        </div>
      ) : (
        button
      )}
      <p role="status" className="text-text-muted empty:hidden">
        {notice}
      </p>
    </>
  );
}
