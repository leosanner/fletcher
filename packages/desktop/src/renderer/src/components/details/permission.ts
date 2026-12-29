import type { Model, PermissionRequest } from "@fletcher/core";

export const permissionSentence = (
  model: Model,
  { wants }: PermissionRequest,
) => `${model.provider} wants to ${wants}.`;
