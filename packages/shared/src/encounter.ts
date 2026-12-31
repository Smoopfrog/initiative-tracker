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
import { applyDamage, grantTempHp, heal } from "./hp";
import type { PlayerEncounterState, VisibleCombatant } from "./playerView";
import { sortByTurnOrder } from "./turnOrder";

export interface EncounterState {
  /** Always kept in turn order. */
  combatants: Combatant[];
  /** 0 until combat starts, then 1, 2, 3… */
  round: number;
  /** Whose turn it is, or null when combat hasn't started. */
  activeCombatantId: string | null;
  /** The campaign's setting, filled in by the API. Left out, NPCs at 0 HP are skipped. */
  downedNpcsTakeTurns?: boolean;
}

export type EncounterAction =
  | { type: "addCombatant"; combatant: NewCombatant }
  | { type: "removeCombatant"; id: string }
  | { type: "updateCombatant"; id: string; changes: CombatantChanges }
  /** New initiative totals by id, applied together with one re-sort (e.g. rolling for all NPCs). */
  | { type: "setInitiatives"; initiatives: Record<string, number> }
  | { type: "applyDamage"; id: string; amount: number }
  | { type: "heal"; id: string; amount: number }
  | { type: "grantTempHp"; id: string; amount: number }
  | { type: "addCondition"; id: string; condition: ActiveCondition }
  | { type: "removeCondition"; id: string; name: string }
  | { type: "startCombat" }
  | { type: "nextTurn" }
  | { type: "previousTurn" }
  | { type: "endCombat" }
  | { type: "clearNpcs" }
  /** Removes everyone and ends combat, for a fresh start. */
  | { type: "clearEncounter" };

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

    case "setInitiatives":
      return setInitiatives(state, action.initiatives);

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

      const first = findTurn(state, -1, 1);

      return {
        ...state,
        round: 1,
        activeCombatantId: first ? state.combatants[first.index].id : null,
      };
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

    case "clearEncounter":
      return state.combatants.length === 0 && state.round === 0
        ? state
        : { ...state, ...initialEncounterState };

    default:
      // A compile error here means an action type isn't handled above.
      action satisfies never;
      return state;
  }
}

function activeIndex(state: EncounterState): number {
  return state.combatants.findIndex((c) => c.id === state.activeCombatantId);
}

/**
 * Whether a combatant gets a turn. NPCs at 0 HP are skipped, unless the campaign
 * says otherwise; player characters at 0 HP still get their turn, because that's
 * when they roll death saves.
 */
export function canTakeTurn(combatant: VisibleCombatant, downedNpcsTakeTurns = false): boolean {
  if (combatant.kind === "pc" || downedNpcsTakeTurns) {
    return true;
  }

  return combatant.hidden ? combatant.hpStatus !== "down" : combatant.hp > 0;
}

/**
 * Who "next turn" would go to, for the DM or a player. Null before combat
 * starts, or when nobody else is left to take a turn.
 */
export function upNext(state: PlayerEncounterState): VisibleCombatant | null {
  const index = state.combatants.findIndex((c) => c.id === state.activeCombatantId);

  if (state.round === 0 || index === -1) {
    return null;
  }

  const next = findTurn(state, index, 1);

  return next && next.index !== index ? state.combatants[next.index] : null;
}

interface TurnPosition {
  index: number;
  /** True if the search went past the end (or start) of the order. */
  wrapped: boolean;
}

/** Walks the order from `from` and returns the first combatant `accept` allows. */
function step<C extends VisibleCombatant>(
  combatants: readonly C[],
  from: number,
  direction: 1 | -1,
  accept: (combatant: C) => boolean
): TurnPosition | null {
  const count = combatants.length;

  for (let distance = 1; distance <= count; distance++) {
    const raw = from + direction * distance;
    const index = ((raw % count) + count) % count;

    if (accept(combatants[index])) {
      return { index, wrapped: raw < 0 || raw >= count };
    }
  }

  return null;
}

/**
 * Finds whose turn comes next (or before) in that direction. Skips combatants
 * who can't take a turn, unless nobody can, so combat never gets stuck.
 */
function findTurn<C extends VisibleCombatant>(
  { combatants, downedNpcsTakeTurns }: { combatants: C[]; downedNpcsTakeTurns?: boolean },
  from: number,
  direction: 1 | -1,
  allowed: (combatant: C) => boolean = () => true
): TurnPosition | null {
  return (
    step(combatants, from, direction, (c) => allowed(c) && canTakeTurn(c, downedNpcsTakeTurns)) ??
    step(combatants, from, direction, allowed)
  );
}

function nextTurn(state: EncounterState): EncounterState {
  const index = activeIndex(state);
  const next = state.round > 0 && index !== -1 && findTurn(state, index, 1);

  if (!next) {
    return state;
  }

  return {
    ...state,
    activeCombatantId: state.combatants[next.index].id,
    round: next.wrapped ? state.round + 1 : state.round,
  };
}

function previousTurn(state: EncounterState): EncounterState {
  const index = activeIndex(state);
  const previous =
    state.round > 0 && index !== -1 && findTurn(state, index, -1);

  // Going back past the top of round 1 would be before combat started.
  if (!previous || (previous.wrapped && state.round === 1)) {
    return state;
  }

  return {
    ...state,
    activeCombatantId: state.combatants[previous.index].id,
    round: previous.wrapped ? state.round - 1 : state.round,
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
 * the next remaining combatant who can take a turn, starting a new round if
 * that wraps around. Removing everyone ends combat.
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

  // `remaining` isn't empty, so someone is always found.
  const next = findTurn(state, index, 1, (c) => !shouldRemove(c))!;

  return {
    ...state,
    combatants: remaining,
    activeCombatantId: state.combatants[next.index].id,
    round: next.wrapped ? state.round + 1 : state.round,
  };
}

/** Applies several initiative changes at once. Unknown ids and non-numbers are ignored. */
function setInitiatives(
  state: EncounterState,
  initiatives: Record<string, number>
): EncounterState {
  let changed = false;

  const combatants = state.combatants.map((combatant) => {
    if (!Object.hasOwn(initiatives, combatant.id)) {
      return combatant;
    }

    const updated = updateCombatant(combatant, { initiative: initiatives[combatant.id] });

    if (updated.initiative === combatant.initiative) {
      return combatant;
    }

    changed = true;
    return updated;
  });

  // The active combatant is tracked by id, so re-sorting mid-combat keeps the right turn.
  return changed ? { ...state, combatants: sortByTurnOrder(combatants) } : state;
}
