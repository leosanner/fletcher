import { useAppStore } from "../store";
import { Button } from "./Button";
import { ExampleDataMark } from "./ExampleDataMark";
import { StatusMark } from "./StatusMark";

export function FirstOpen() {
  const accounts = useAppStore((state) => state.accounts);
  const openRepository = useAppStore((state) => state.openRepository);

  return (
    // `m-auto` centers the block and still lets a short window scroll to it.
    <div className="m-auto flex w-[480px] flex-col items-start gap-[28px] py-[24px]">
      <div className="flex flex-col gap-[10px]">
        <h1 className="text-display">Open a repository to start</h1>
        <p className="text-text-muted">
          Fletcher runs your development workflow on it, using the agents you
          already subscribe to. The repository needs no setup files.
        </p>
      </div>
      <Button variant="filled" onClick={openRepository}>
        Open repository
      </Button>
      <div className="flex w-full flex-col items-start">
        <ul aria-label="Accounts" className="w-full">
          {accounts.map((account) => (
            <li
              key={account.name}
              className="flex items-center gap-[8px] border-border-hairline border-t py-[11px]"
            >
              <span className="text-title">{account.name}</span>
              <span className="ml-auto font-mono text-mono text-text-muted">
                {account.signedIn ? "Signed in" : account.hint}
              </span>
              {account.signedIn && <StatusMark status="done" />}
            </li>
          ))}
        </ul>
        <ExampleDataMark />
      </div>
    </div>
  );
}
