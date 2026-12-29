import type { Tokens } from "@fletcher/core";

export type Fact = {
  label: string;
  value: string | number;
  /** The provider did not send it, or not all of it. */
  missing?: boolean;
};

export function tokensFact(tokens: Tokens): Fact {
  const label = "Tokens";
  if (tokens === "after-turn") return { label, value: "After this turn" };
  if (typeof tokens === "number") {
    return { label, value: tokens.toLocaleString("en-US") };
  }
  return { label, value: "Not reported", missing: true };
}

export function FactValue({ fact }: { fact: Fact }) {
  return (
    <span
      className={`text-right font-mono text-mono break-all ${
        fact.missing ? "text-text-muted" : ""
      }`}
    >
      {fact.value}
    </span>
  );
}
