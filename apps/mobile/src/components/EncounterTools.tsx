import { StyleSheet, View } from "react-native";
import { randomUUID } from "expo-crypto";
import {
  charactersNotInEncounter,
  combatantFromCharacter,
  rollNpcInitiatives,
} from "@initiative/shared";
import { Button } from "@/components/Button";
import { spacing } from "@/constants/theme";
import { useEncounter } from "@/state/EncounterProvider";
import { useRoster } from "@/state/RosterProvider";

/** Buttons above the combatant list: add the saved party, and roll for the NPCs. */
export function EncounterTools() {
  const { state, dispatch } = useEncounter();
  const { state: roster } = useRoster();

  const missing = charactersNotInEncounter(roster.characters, state.combatants);
  // Rolling everyone mid-fight would reshuffle the order, so this is only offered before combat.
  const canRollNpcs = state.round === 0 && state.combatants.some((c) => c.kind === "npc");

  if (missing.length === 0 && !canRollNpcs) {
    return null;
  }

  const addPartyLabel = missing.length === 1 ? `Add ${missing[0].name}` : `Add party (${missing.length})`;

  return (
    <View style={styles.tools}>
      {missing.length > 0 ? (
        <Button
          label={addPartyLabel}
          variant="secondary"
          accessibilityLabel={`Add ${missing.map((c) => c.name).join(", ")} to the encounter`}
          style={styles.button}
          onPress={() =>
            missing.forEach((character) =>
              dispatch({
                type: "addCombatant",
                combatant: combatantFromCharacter(character, randomUUID()),
              })
            )
          }
        />
      ) : null}

      {canRollNpcs ? (
        <Button
          label="Roll NPC initiative"
          variant="secondary"
          accessibilityLabel="Roll initiative for all NPCs"
          style={styles.button}
          onPress={() =>
            dispatch({ type: "setInitiatives", initiatives: rollNpcInitiatives(state.combatants) })
          }
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tools: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
  button: { flexGrow: 1, flexBasis: 140 },
});
