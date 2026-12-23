export type Fields = Record<string, unknown>;

export const isObject = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** `value` if it is an object, so that its fields can be read. */
export const fields = (value: unknown): Fields =>
  isObject(value) ? value : {};
