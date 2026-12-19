import type { EncounterAction } from "@initiative/shared";

/**
 * A sample fight, offered on an empty encounter so there's something to try.
 * It's a list of real actions rather than a finished state, so it goes through
 * the reducer like any other change and can never get out of step with the rules.
 */
export const demoEncounterActions: readonly EncounterAction[] = [
  {
    type: "addCombatant",
    combatant: { id: "pip", name: "Pip", kind: "pc", initiative: 20, initiativeBonus: 4, ac: 15, maxHp: 27 },
  },
  {
    type: "addCombatant",
    combatant: { id: "thorin", name: "Thorin", kind: "pc", initiative: 17, initiativeBonus: 1, ac: 18, maxHp: 44, hp: 38 },
  },
  { type: "grantTempHp", id: "thorin", amount: 5 },
  {
    type: "addCombatant",
    combatant: { id: "goblin-boss", name: "Goblin Boss", initiative: 14, initiativeBonus: 2, ac: 17, maxHp: 21 },
  },
  {
    type: "addCombatant",
    combatant: { id: "lyra", name: "Lyra", kind: "pc", initiative: 12, initiativeBonus: 3, ac: 12, maxHp: 22, hp: 9 },
  },
  { type: "addCondition", id: "lyra", condition: { name: "Exhaustion", level: 1 } },
  {
    type: "addCondition",
    id: "pip",
    condition: { custom: true, name: "Blessed", note: "from Lyra" },
  },
  {
    type: "addCombatant",
    combatant: { id: "goblin-1", name: "Goblin 1", initiative: 9, initiativeBonus: 2, ac: 15, maxHp: 7 },
  },
  { type: "addCondition", id: "goblin-1", condition: { name: "Prone" } },
  {
    type: "addCombatant",
    combatant: { id: "goblin-2", name: "Goblin 2", initiative: 9, initiativeBonus: 2, ac: 15, maxHp: 7, hp: 0 },
  },
];
