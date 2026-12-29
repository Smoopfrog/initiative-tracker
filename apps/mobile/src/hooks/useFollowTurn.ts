import { useEffect, useRef } from "react";
import type { FlatList } from "react-native";
import type { PlayerEncounterState } from "@initiative/shared";

/** Where the active combatant lands on screen: near the top, with room to see who's coming up. */
const VIEW_POSITION = 0.25;

/** Long enough for rows that weren't drawn yet to be measured. */
const RETRY_MS = 100;

/**
 * Props for the combatant list that keep whoever's turn it is on screen. It only
 * moves when the turn or their place in the order changes, so scrolling around
 * to look at someone else isn't interrupted.
 */
export function useFollowTurn({ combatants, activeCombatantId }: PlayerEncounterState) {
  const ref = useRef<FlatList>(null);
  const target = useRef(-1);
  const index = combatants.findIndex((c) => c.id === activeCombatantId);

  const scroll = () => {
    if (target.current !== -1) {
      ref.current?.scrollToIndex({ index: target.current, viewPosition: VIEW_POSITION });
    }
  };

  useEffect(() => {
    target.current = index;

    if (index !== -1) {
      ref.current?.scrollToIndex({ index, viewPosition: VIEW_POSITION });
    }
  }, [activeCombatantId, index]);

  return {
    ref,
    // Fights are small, so draw everyone at once: rows must exist to be scrolled to.
    initialNumToRender: Math.max(combatants.length, 1),
    onScrollToIndexFailed: () => {
      setTimeout(scroll, RETRY_MS);
    },
  };
}
