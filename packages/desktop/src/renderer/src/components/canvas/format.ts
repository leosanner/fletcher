import type { Model } from "@fletcher/core";

export const modelName = (model: Model) => `${model.provider} · ${model.name}`;

/** "9m 04s" */
export const duration = (seconds: number) =>
  `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, "0")}s`;
