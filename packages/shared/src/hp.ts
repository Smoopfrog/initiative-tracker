import type { Combatant } from "./combatant";
import { toInt } from "./numbers";

export type HpStatus = "healthy" | "bloodied" | "down";

/** Non-negative whole number; anything invalid counts as 0. */
const toAmount = (amount: number) => Math.max(0, toInt(amount));

/** Damage comes out of temp HP first, then HP. HP never goes below 0. */
export function applyDamage(combatant: Combatant, amount: number): Combatant {
  const damage = toAmount(amount);

  if (damage === 0) {
    return combatant;
  }

  const absorbed = Math.min(combatant.tempHp, damage);

  return {
    ...combatant,
    tempHp: combatant.tempHp - absorbed,
    hp: Math.max(0, combatant.hp - (damage - absorbed)),
  };
}

/** Healing restores HP up to max HP. It never adds temp HP. */
export function heal(combatant: Combatant, amount: number): Combatant {
  const healing = toAmount(amount);
  const hp = Math.min(combatant.maxHp, combatant.hp + healing);

  return hp === combatant.hp ? combatant : { ...combatant, hp };
}

/** Temp HP doesn't stack: the combatant keeps whichever amount is higher. */
export function grantTempHp(combatant: Combatant, amount: number): Combatant {
  const tempHp = toAmount(amount);

  return tempHp > combatant.tempHp ? { ...combatant, tempHp } : combatant;
}

/** "Bloodied" means at or below half of max HP. */
export function getHpStatus(combatant: Combatant): HpStatus {
  if (combatant.hp <= 0) {
    return "down";
  }

  return combatant.hp <= combatant.maxHp / 2 ? "bloodied" : "healthy";
}
