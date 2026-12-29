import type { Combatant } from "./combatant";
import { parseWholeNumber } from "./combatantForm";

/** The most the API accepts, above or below zero. Far beyond any real total, so it only catches typos. */
export const MAX_INITIATIVE = 1_000;

export type InitiativeFormResult =
  | { ok: true; initiatives: Record<string, number> }
  /** Error messages by combatant id. */
  | { ok: false; errors: Record<string, string> };

/**
 * Everyone in the order they're listed for typing in initiative: player
 * characters, then NPCs, by name. It ignores initiative, so rows don't move
 * when someone's number changes.
 */
export function initiativeEntryOrder(combatants: readonly Combatant[]): Combatant[] {
  return [...combatants].sort(
    (a, b) =>
      Number(b.kind === "pc") - Number(a.kind === "pc") ||
      a.name.localeCompare(b.name, undefined, { numeric: true }) ||
      (a.id < b.id ? -1 : 1)
  );
}

/**
 * Checks the text typed for each combatant. Empty boxes are left out, so those
 * combatants keep their number, including one a player set in the meantime. Text
 * for anyone no longer in the encounter is ignored.
 */
export function parseInitiatives(
  combatants: readonly Combatant[],
  texts: Readonly<Record<string, string>>
): InitiativeFormResult {
  const initiatives: Record<string, number> = {};
  const errors: Record<string, string> = {};

  for (const { id } of combatants) {
    const text = (texts[id] ?? "").trim();

    if (text === "") {
      continue;
    }

    const value = parseWholeNumber(text);

    if (value === null) {
      errors[id] = "Enter a whole number";
    } else if (Math.abs(value) > MAX_INITIATIVE) {
      errors[id] = "That number is too big";
    } else {
      initiatives[id] = value;
    }
  }

  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, initiatives };
}
