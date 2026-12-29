import { useState } from "react";
import { Button } from "../Button";
import { nothingOnGitHub } from "./github";

/** A button for GitHub, which says instead why the app is not left. */
export function OpenOnGitHub({
  variant,
  className,
}: Pick<Parameters<typeof Button>[0], "variant" | "className">) {
  const [notice, setNotice] = useState("");

  return (
    <>
      <Button
        variant={variant}
        className={className}
        onClick={() => setNotice(nothingOnGitHub)}
      >
        Open on GitHub
      </Button>
      <p role="status" className="text-text-muted empty:hidden">
        {notice}
      </p>
    </>
  );
}
