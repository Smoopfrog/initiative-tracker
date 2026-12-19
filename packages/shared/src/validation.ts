/** Small checks for data that can't be trusted, like saved files. */

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const isNonEmptyString = (value: unknown): value is string =>
  typeof value === "string" && value.trim() !== "";

export const isWholeNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value);

export const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

export type JsonResult = { ok: true; data: unknown } | { ok: false; error: string };

export function parseJson(text: string): JsonResult {
  try {
    return { ok: true, data: JSON.parse(text) };
  } catch {
    return { ok: false, error: "Saved data isn't valid JSON" };
  }
}
