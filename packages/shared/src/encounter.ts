import {
  addCondition,
  createCombatant,
  removeCondition,
  updateCombatant,
  type ActiveCondition,
  type Combatant,
  type CombatantChanges,
  type NewCombatant,
} from "./combatant";
import type { DndConditionName } from "./conditions";
import { applyDamage, grantTempHp, heal } from "./hp";
import { sortByTurnOrder } from "./turnOrder";

export interface EncounterState {
  /** Always kept in turn order. */
  combatants: Combatant[];
  /** 0 until combat starts, then 1, 2, 3… */
  round: number;
  /** Whose turn it is, or null when combat hasn't started. */
  activeCombatantId: string | null;
}

export type EncounterAction =
  | { type: "addCombatant"; combatant: NewCombatant }
  | { type: "removeCombatant"; id: string }
  | { type: "updateCombatant"; id: string; changes: CombatantChanges }
  | { type: "applyDamage"; id: string; amount: number }
  | { type: "heal"; id: string; amount: number }
  | { type: "grantTempHp"; id: string; amount: number }
  | { type: "addCondition"; id: string; condition: ActiveCondition }
  | { type: "removeCondition"; id: string; name: DndConditionName }
  | { type: "startCombat" }
  | { type: "nextTurn" }
  | { type: "previousTurn" }
  | { type: "endCombat" }
  | { type: "clearNpcs" };

export const initialEncounterState: EncounterState = {
  combatants: [],
  round: 0,
  activeCombatantId: null,
};

/**
 * All encounter changes go through here. It's pure: no ids are generated and
 * nothing is saved. Actions that don't apply (an unknown id, "next turn"
 * before combat starts) return the same state object unchanged.
 */
export function encounterReducer(
  state: EncounterState,
  action: EncounterAction
): EncounterState {
  switch (action.type) {
    case "addCombatant": {
      if (state.combatants.some((c) => c.id === action.combatant.id)) {
        return state;
      }

      return {
        ...state,
        combatants: sortByTurnOrder([
          ...state.combatants,
          createCombatant(action.combatant),
        ]),
      };
    }

    case "removeCombatant":
      return removeWhere(state, (c) => c.id === action.id);

    case "updateCombatant":
      // Changing initiative can change the order, so re-sort.
      return updateOne(state, action.id, (c) => updateCombatant(c, action.changes), {
        resort: true,
      });

    case "applyDamage":
      return updateOne(state, action.id, (c) => applyDamage(c, action.amount));

    case "heal":
      return updateOne(state, action.id, (c) => heal(c, action.amount));

    case "grantTempHp":
      return updateOne(state, action.id, (c) => grantTempHp(c, action.amount));

    case "addCondition":
      return updateOne(state, action.id, (c) => addCondition(c, action.condition));

    case "removeCondition":
      return updateOne(state, action.id, (c) => removeCondition(c, action.name));

    case "startCombat": {
      if (state.round > 0 || state.combatants.length === 0) {
        return state;
      }

      return { ...state, round: 1, activeCombatantId: state.combatants[0].id };
    }

    case "nextTurn":
      return nextTurn(state);

    case "previousTurn":
      return previousTurn(state);

    case "endCombat":
      return state.round === 0
        ? state
        : { ...state, round: 0, activeCombatantId: null };

    case "clearNpcs":
      return removeWhere(state, (c) => c.kind === "npc");

    default:
      // A compile error here means an action type isn't handled above.
      action satisfies never;
      return state;
  }
}

function activeIndex(state: EncounterState): number {
  return state.combatants.findIndex((c) => c.id === state.activeCombatantId);
}

function nextTurn(state: EncounterState): EncounterState {
  const index = activeIndex(state);

  if (state.round === 0 || index === -1) {
    return state;
  }

  const nextIndex = (index + 1) % state.combatants.length;

  return {
    ...state,
    activeCombatantId: state.combatants[nextIndex].id,
    round: nextIndex === 0 ? state.round + 1 : state.round,
  };
}

function previousTurn(state: EncounterState): EncounterState {
  const index = activeIndex(state);

  if (state.round === 0 || index === -1) {
    return state;
  }

  if (index > 0) {
    return { ...state, activeCombatantId: state.combatants[index - 1].id };
  }

  // At the top of the order: go back to the end of the previous round,
  // unless this is already the very first turn.
  if (state.round === 1) {
    return state;
  }

  return {
    ...state,
    activeCombatantId: state.combatants[state.combatants.length - 1].id,
    round: state.round - 1,
  };
}

function updateOne(
  state: EncounterState,
  id: string,
  update: (combatant: Combatant) => Combatant,
  { resort = false } = {}
): EncounterState {
  const current = state.combatants.find((c) => c.id === id);

  if (!current) {
    return state;
  }

  const updated = update(current);

  if (updated === current) {
    return state;
  }

  const combatants = state.combatants.map((c) => (c.id === id ? updated : c));

  return { ...state, combatants: resort ? sortByTurnOrder(combatants) : combatants };
}

/**
 * Removes combatants. If the active combatant is removed, the turn passes to
 * the next remaining combatant in order, starting a new round if that wraps
 * around. Removing everyone ends combat.
 */
function removeWhere(
  state: EncounterState,
  shouldRemove: (combatant: Combatant) => boolean
): EncounterState {
  const remaining = state.combatants.filter((c) => !shouldRemove(c));

  if (remaining.length === state.combatants.length) {
    return state;
  }

  if (remaining.length === 0) {
    return { ...state, combatants: [], round: 0, activeCombatantId: null };
  }

  const index = activeIndex(state);

  if (index === -1 || !shouldRemove(state.combatants[index])) {
    return { ...state, combatants: remaining };
  }

  const count = state.combatants.length;

  for (let step = 1; step < count; step++) {
    const candidate = state.combatants[(index + step) % count];

    if (!shouldRemove(candidate)) {
      return {
        ...state,
        combatants: remaining,
        activeCombatantId: candidate.id,
        round: index + step >= count ? state.round + 1 : state.round,
      };
    }
  }

  // Unreachable: `remaining` is not empty, so the loop finds someone.
  return state;
}
