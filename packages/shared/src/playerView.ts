import { isCustomCondition, type ActiveCondition, type Combatant } from "./combatant";
import type { EncounterAction, EncounterState } from "./encounter";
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

const isPlayedBy = (combatant: Combatant, characterId: string | null) =>
  characterId !== null && combatant.characterId === characterId;

/** The encounter as a player may see it. `characterId` is the character they play, if any. */
export function toPlayerView(
  state: EncounterState,
  characterId: string | null
): PlayerEncounterState {
  return {
    ...state,
    combatants: state.combatants.map((combatant) =>
      combatant.kind === "pc" || isPlayedBy(combatant, characterId) ? combatant : hide(combatant)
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
  state: EncounterState,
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
