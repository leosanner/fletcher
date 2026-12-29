import { isSameModel, type Model } from "@fletcher/core";
import type { ComponentProps } from "react";
import { useAppStore } from "../store";
import { modelName } from "./canvas/format";
import { Dropdown } from "./Dropdown";

/** The choice of a model for a role, out of those there are. */
export function ModelDropdown({
  value,
  onChange,
  without,
  ...dropdown
}: Pick<
  ComponentProps<typeof Dropdown>,
  "id" | "className" | "itemClassName" | "placeholder"
> & {
  /** Absent while none is chosen. */
  value: Model | undefined;
  onChange: (model: Model) => void;
  /** One that is not to be chosen. */
  without?: Model;
}) {
  const models = useAppStore((state) => state.models);
  const offered = models.filter(
    (model) => !without || !isSameModel(model, without),
  );

  return (
    <Dropdown
      {...dropdown}
      value={value ? modelName(value) : ""}
      onChange={(name) => {
        const model = offered.find((one) => modelName(one) === name);
        if (model) onChange(model);
      }}
      options={offered.map((model) => ({
        value: modelName(model),
        label: modelName(model),
      }))}
    />
  );
}
