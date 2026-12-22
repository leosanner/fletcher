// Shared by both providers, so that their sessions can be compared.
export const scenarios = {
  "fix-bug":
    "A test in this repository is failing. Find the bug, fix it and run the tests.",
};

export type Scenario = keyof typeof scenarios;
