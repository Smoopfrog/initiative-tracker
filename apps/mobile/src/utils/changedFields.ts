/** The fields in `after` that differ from `before`, so saving a form sends only what was edited. */
export function changedFields<T extends object>(before: T, after: Partial<T>): Partial<T> {
  const changes: Partial<T> = {};

  for (const key of Object.keys(after) as (keyof T)[]) {
    if (after[key] !== before[key]) {
      changes[key] = after[key];
    }
  }

  return changes;
}
