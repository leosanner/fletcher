// Shared by both providers, so that their sessions can be compared.
export const scenarios = {
  "fix-bug":
    "A test in this repository is failing. Find the bug, fix it and run the tests.",
  // Short, for comparing hosts: one command, which shows what `PATH` it gets.
  minimal: "Run `node --version` and reply with what it prints.",
};

export type Scenario = keyof typeof scenarios;
