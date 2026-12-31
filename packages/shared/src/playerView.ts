import { isCustomCondition, type ActiveCondition, type Combatant } from "./combatant";
import { isCharacterDetails } from "./character";
import { encounterReducer, initialEncounterState, type EncounterAction, type EncounterState } from "./encounter";
import { getHpStatus, type HpStatus } from "./hp";
import { compareTurnOrder } from "./turnOrder";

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

/**
 * Players change only their own character. Not who it is or whether it's an NPC,
 * though: that decides who plays it. The DM can do anything.
 */
export function canPlayerDo(
  state: Pick<PlayerEncounterState, "combatants">,
  action: EncounterAction,
  characterId: string | null
): boolean {
  const isTheirs = (id: string) =>
    state.combatants.some((c) => c.id === id && isPlayedBy(c, characterId));

  switch (action.type) {
    case "applyDamage":
    case "heal":
    case "grantTempHp":
    case "addCondition":
    case "removeCondition":
      return isTheirs(action.id);
    case "updateCombatant":
      return isTheirs(action.id) && isCharacterDetails(action.changes);
    case "setInitiatives": {
      const ids = Object.keys(action.initiatives);
      return ids.length > 0 && ids.every(isTheirs);
    }
    case "addCombatant":
    case "removeCombatant":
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
  if (!canPlayerDo(state, action, characterId)) {
    return state;
  }

  const theirs = state.combatants.filter((c) => isPlayedBy(c, characterId));
  const changed = encounterReducer({ ...initialEncounterState, combatants: theirs }, action)
    .combatants.filter((c) => !theirs.includes(c));

  return changed.reduce(replaceCombatant, state);
}

/** Swaps in a changed combatant, moving it if its place in the turn order changed. */
function replaceCombatant(state: PlayerEncounterState, changed: Combatant): PlayerEncounterState {
  const before = state.combatants.find((c) => c.id === changed.id);

  if (before && !before.hidden && compareTurnOrder(before, changed) === 0) {
    return { ...state, combatants: state.combatants.map((c) => (c === before ? changed : c)) };
  }

  const others = state.combatants.filter((c) => c !== before);
  const next = others.findIndex((other) => goesBefore(changed, other));
  const index = next === -1 ? others.length : next;
  return { ...state, combatants: [...others.slice(0, index), changed, ...others.slice(index)] };
}

/**
 * A monster's bonus is secret, so a tie with one is a guess, in the player's
 * favor. The server knows, and its answer puts it right a moment later.
 */
const goesBefore = (combatant: Combatant, other: VisibleCombatant) =>
  other.hidden
    ? combatant.initiative >= other.initiative
    : compareTurnOrder(combatant, other) < 0;
