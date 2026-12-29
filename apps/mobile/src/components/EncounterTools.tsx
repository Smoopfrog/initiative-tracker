import { StyleSheet, View } from "react-native";
import { randomUUID } from "expo-crypto";
import { router } from "expo-router";
import {
  combatantFromCharacter,
  partyNotInEncounter,
  rollNpcInitiatives,
} from "@initiative/shared";
import { Button } from "@/components/Button";
import { spacing } from "@/constants/theme";
import { useDmEncounter, useRoster } from "@/state/AppDataProvider";

/** Buttons above the combatant list: add the saved party, and set initiative before combat. */
export function EncounterTools() {
  const { state, dispatch } = useDmEncounter();
  const { state: roster } = useRoster();

  const missing = partyNotInEncounter(roster.characters, state.combatants);
  // Changing everyone mid-fight would reshuffle the order, so this is only offered before combat.
  const canSetInitiative = state.round === 0 && state.combatants.length > 0;
  const canRollNpcs = canSetInitiative && state.combatants.some((c) => c.kind === "npc");

  if (missing.length === 0 && !canSetInitiative) {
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

      {canSetInitiative ? (
        <Button
          label="Enter initiative"
          variant="secondary"
          accessibilityLabel="Enter everyone's initiative"
          style={styles.button}
          onPress={() => router.push("/initiative")}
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
