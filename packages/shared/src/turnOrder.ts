import type { Combatant } from "./combatant";

const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Turn order, highest first. Ties are broken by, in order:
 * 1. higher initiative bonus
 * 2. player characters before NPCs
 * 3. name, then id, so the order is always the same on every device
 */
export function compareTurnOrder(a: Combatant, b: Combatant): number {
  return (
    b.initiative - a.initiative ||
    b.initiativeBonus - a.initiativeBonus ||
    Number(b.kind === "pc") - Number(a.kind === "pc") ||
    compareText(a.name, b.name) ||
    compareText(a.id, b.id)
  );
}

/** Returns a sorted copy; the input array is never changed. */
export function sortByTurnOrder(combatants: readonly Combatant[]): Combatant[] {
  return [...combatants].sort(compareTurnOrder);
}
