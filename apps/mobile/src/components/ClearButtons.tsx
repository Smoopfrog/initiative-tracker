import { StyleSheet, View } from "react-native";
import { ConfirmButton } from "@/components/ConfirmButton";
import { spacing } from "@/constants/theme";
import { useDmEncounter } from "@/state/AppDataProvider";

/**
 * Below the combatant list: clear the monsters between fights (the party
 * stays), or clear everyone for a fresh start. Both need two taps.
 */
export function ClearButtons() {
  const { state, dispatch } = useDmEncounter();
  const npcCount = state.combatants.filter((c) => c.kind === "npc").length;

  if (state.combatants.length === 0) {
    return null;
  }

  return (
    <View style={styles.buttons}>
      {npcCount > 0 ? (
        <ConfirmButton
          label="Clear monsters"
          confirmLabel={`Tap again to remove ${npcCount} NPC${npcCount === 1 ? "" : "s"}`}
          onConfirm={() => dispatch({ type: "clearNpcs" })}
        />
      ) : null}
      <ConfirmButton
        label="Clear everyone"
        confirmLabel="Tap again to clear the encounter"
        onConfirm={() => dispatch({ type: "clearEncounter" })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  buttons: { gap: spacing.md, marginTop: spacing.lg },
});
