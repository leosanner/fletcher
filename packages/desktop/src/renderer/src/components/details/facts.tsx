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

/** Facts one to a row, the label at the left and the value at the right. */
export function FactList({ label, facts }: { label: string; facts: Fact[] }) {
  return (
    <ul aria-label={label} className="flex flex-col gap-2.5">
      {facts.map((fact) => (
        <li
          key={fact.label}
          className="flex items-center justify-between gap-3"
        >
          <span className="text-text-muted">{fact.label}</span>
          <FactValue fact={fact} />
        </li>
      ))}
    </ul>
  );
}
