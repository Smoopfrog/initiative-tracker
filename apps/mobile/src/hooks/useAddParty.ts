import { randomUUID } from "expo-crypto";
import { combatantFromCharacter, partyNotInEncounter } from "@initiative/shared";
import { useDmEncounter, useRoster } from "@/state/AppDataProvider";

/** Adds every saved player character who isn't in the fight yet. Null when they all are. */
export function useAddParty() {
  const { state, dispatch } = useDmEncounter();
  const { state: roster } = useRoster();
  const missing = partyNotInEncounter(roster.characters, state.combatants);

  if (missing.length === 0) {
    return null;
  }

  return {
    label: missing.length === 1 ? `Add ${missing[0].name}` : `Add party (${missing.length})`,
    onPress: () =>
      missing.forEach((character) =>
        dispatch({
          type: "addCombatant",
          combatant: combatantFromCharacter(character, randomUUID()),
        })
      ),
  };
}
