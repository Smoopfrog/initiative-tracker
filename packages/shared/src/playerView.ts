import { isCustomCondition, type ActiveCondition, type Combatant } from "./combatant";
import { encounterReducer, initialEncounterState, type EncounterAction, type EncounterState } from "./encounter";
import { getHpStatus, type HpStatus } from "./hp";

/** What a player sees of a monster: no numbers except its place in the order. */
export interface HiddenCombatant {
  hidden: true;
  id: string;
  name: string;
  kind: "npc";
  initiative: number;
  hpStatus: HpStatus;
  conditions: ActiveCondition[];
}

export type VisibleCombatant = (Combatant & { hidden?: never }) | HiddenCombatant;

export interface PlayerEncounterState extends Omit<EncounterState, "combatants"> {
  combatants: VisibleCombatant[];
}

/**
 * Whether this is the character with that id. Never true for an NPC, even one
 * that was a player's before. Also tells TypeScript its numbers are there.
 */
export const isPlayedBy = (
  combatant: VisibleCombatant,
  characterId: string | null
): combatant is Combatant =>
  combatant.kind === "pc" && characterId !== null && combatant.characterId === characterId;

/** The encounter as a player may see it: player characters in full, and only the outline of NPCs. */
export function toPlayerView(state: EncounterState): PlayerEncounterState {
  return {
    ...state,
    combatants: state.combatants.map((combatant) =>
      combatant.kind === "pc" ? combatant : hide(combatant)
    ),
  };
}

/** Lists what to keep, so a field added to Combatant later stays secret until it's added here. */
function hide(combatant: Combatant): HiddenCombatant {
  return {
    hidden: true,
    id: combatant.id,
    name: combatant.name,
    kind: "npc",
    initiative: combatant.initiative,
    hpStatus: getHpStatus(combatant),
    // Notes on a monster are the DM's own.
    conditions: combatant.conditions.map((condition) =>
      isCustomCondition(condition) ? { custom: true, name: condition.name } : condition
    ),
  };
}

/** Players change only their own character's HP and conditions. The DM can do anything. */
export function canPlayerDo(
  state: Pick<PlayerEncounterState, "combatants">,
  action: EncounterAction,
  characterId: string | null
): boolean {
  switch (action.type) {
    case "applyDamage":
    case "heal":
    case "grantTempHp":
    case "addCondition":
    case "removeCondition":
      return state.combatants.some((c) => c.id === action.id && isPlayedBy(c, characterId));
    case "addCombatant":
    case "removeCombatant":
    case "updateCombatant":
    case "setInitiatives":
    case "startCombat":
    case "nextTurn":
    case "previousTurn":
    case "endCombat":
    case "clearNpcs":
    case "clearEncounter":
      return false;
    default:
      // A compile error here means a new action needs a decision above.
      return action satisfies never;
  }
}

/**
 * encounterReducer for a player's phone, which doesn't have the monsters'
 * numbers. Their own character is all they can change, so that's all it needs.
 */
export function playerReducer(
  state: PlayerEncounterState,
  action: EncounterAction,
  characterId: string | null
): PlayerEncounterState {
  if (!("id" in action) || !canPlayerDo(state, action, characterId)) {
    return state;
  }

  const before = state.combatants.find((c) => c.id === action.id);

  if (!before || before.hidden) {
    return state;
  }

  const [after] = encounterReducer({ ...initialEncounterState, combatants: [before] }, action).combatants;

  return after === before
    ? state
    : { ...state, combatants: state.combatants.map((c) => (c === before ? after : c)) };
}
