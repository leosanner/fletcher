import type { Status } from "@fletcher/core";
import blocked from "../assets/status/blocked.svg";
import done from "../assets/status/done.svg";
import failed from "../assets/status/failed.svg";
import running from "../assets/status/running.svg";
import skipped from "../assets/status/skipped.svg";
import waiting from "../assets/status/waiting.svg";

const icons: Record<Status, string> = {
  done,
  running,
  waiting,
  failed,
  blocked,
  skipped,
};

/** The icon of a status. Put words next to it. */
export function StatusIcon({ status }: { status: Status }) {
  return (
    <img
      src={icons[status]}
      alt=""
      width={11}
      height={11}
      className="shrink-0"
    />
  );
}
