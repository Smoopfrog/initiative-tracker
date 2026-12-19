import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { combatantToForm, type Combatant } from "@initiative/shared";
import { Button } from "@/components/Button";
import { CombatantForm, useCombatantForm } from "@/components/CombatantForm";
import { HpAdjuster } from "@/components/HpAdjuster";
import { colors, spacing } from "@/constants/theme";
import { useEncounter } from "@/state/EncounterProvider";
import { closeModal } from "@/utils/navigation";

export default function EditCombatantScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state } = useEncounter();
  const combatant = state.combatants.find((c) => c.id === id);

  if (!combatant) {
    return (
      <View style={styles.missing}>
        <Text style={styles.missingText}>This combatant isn&apos;t in the encounter.</Text>
        <Button label="Back to encounter" variant="secondary" onPress={closeModal} />
      </View>
    );
  }

  // Keyed by id so the form starts fresh for each combatant.
  return <EditCombatant key={combatant.id} combatant={combatant} />;
}

function EditCombatant({ combatant }: { combatant: Combatant }) {
  const { dispatch } = useEncounter();
  const form = useCombatantForm(combatantToForm(combatant));
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const save = () => {
    const values = form.submit();

    if (!values) {
      return;
    }

    dispatch({ type: "updateCombatant", id: combatant.id, changes: values });
    closeModal();
  };

  // Two taps instead of a pop-up, because React Native's Alert does nothing on web.
  const remove = () => {
    if (!confirmingDelete) {
      setConfirmingDelete(true);
      return;
    }

    closeModal();
    dispatch({ type: "removeCombatant", id: combatant.id });
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <Stack.Screen options={{ title: combatant.name }} />

      <HpAdjuster combatant={combatant} dispatch={dispatch} />

      <View style={styles.section}>
        <Text style={styles.heading} accessibilityRole="header">
          Details
        </Text>
        <CombatantForm form={form} />
        <Button label="Save changes" onPress={save} />
      </View>

      <Button
        label={confirmingDelete ? `Tap again to remove ${combatant.name}` : "Remove from encounter"}
        variant={confirmingDelete ? "danger" : "secondary"}
        onPress={remove}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.xl },
  section: { gap: spacing.lg },
  heading: { fontSize: 20, fontWeight: "700", color: colors.text },
  missing: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.lg,
    padding: spacing.lg,
    backgroundColor: colors.background,
  },
  missingText: { fontSize: 16, color: colors.textMuted },
});
