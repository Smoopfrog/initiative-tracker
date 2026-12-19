import {
  encounterReducer,
  initialEncounterState,
  type EncounterAction,
  type EncounterState,
} from "@initiative/shared";

/**
 * A sample fight so the screen has something to show before combatants can be
 * added from the app. Built by running real actions through the reducer, so it
 * can never get out of step with the rules.
 */
export function createDemoEncounter(): EncounterState {
  const actions: EncounterAction[] = [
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

  return actions.reduce(encounterReducer, initialEncounterState);
}
