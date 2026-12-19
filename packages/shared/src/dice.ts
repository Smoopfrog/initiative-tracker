import type { Combatant } from "./combatant";
import { clamp, toInt } from "./numbers";

/** Returns a number from 0 (inclusive) to 1 (exclusive), like Math.random. Tests pass their own. */
export type RandomSource = () => number;

/** Rolls one die with the given number of sides, from 1 to `sides`. */
export function rollDie(sides: number, random: RandomSource = Math.random): number {
  // clamp guards against a random source that returns exactly 1.
  return clamp(Math.floor(random() * sides) + 1, 1, sides);
}

export interface InitiativeRoll {
  /** The d20 result, 1–20. */
  roll: number;
  bonus: number;
  /** roll + bonus. */
  total: number;
}

/** Initiative is 1d20 + the initiative bonus. */
export function rollInitiative(bonus: number, random: RandomSource = Math.random): InitiativeRoll {
  const roll = rollDie(20, random);
  const safeBonus = toInt(bonus);

  return { roll, bonus: safeBonus, total: roll + safeBonus };
}

/** Rolls initiative for every NPC. Returns new initiative totals by combatant id. */
export function rollNpcInitiatives(
  combatants: readonly Combatant[],
  random: RandomSource = Math.random
): Record<string, number> {
  return Object.fromEntries(
    combatants
      .filter((c) => c.kind === "npc")
      .map((c) => [c.id, rollInitiative(c.initiativeBonus, random).total])
  );
}

/** "14 + 2 = 16", "3 − 1 = 2", or just "17" with no bonus. */
export function describeInitiativeRoll({ roll, bonus, total }: InitiativeRoll): string {
  if (bonus === 0) {
    return String(total);
  }

  return `${roll} ${bonus > 0 ? "+" : "−"} ${Math.abs(bonus)} = ${total}`;
}
