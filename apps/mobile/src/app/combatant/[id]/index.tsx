import { ScrollView, StyleSheet, Text, View } from "react-native";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { combatantToForm, type Combatant } from "@initiative/shared";
import { Button } from "@/components/Button";
import { CombatantForm, useCombatantForm } from "@/components/CombatantForm";
import { ConditionBadge } from "@/components/ConditionBadge";
import { ConfirmButton } from "@/components/ConfirmButton";
import { HpAdjuster } from "@/components/HpAdjuster";
import { InitiativeSetter } from "@/components/InitiativeSetter";
import { MissingItem } from "@/components/MissingItem";
import { PartySection } from "@/components/PartySection";
import { dismissKeyboardMode } from "@/constants/keyboards";
import { colors, spacing } from "@/constants/theme";
import { useDmEncounter, useEditableCombatant, useEncounter } from "@/state/AppDataProvider";
import { closeModal } from "@/utils/navigation";

export default function EditCombatantScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const combatant = useEditableCombatant(id);

  if (!combatant) {
    return <MissingItem message="There's no combatant here that you can change." />;
  }

  // Keyed by id so the form starts fresh for each combatant.
  return <EditCombatant key={combatant.id} combatant={combatant} />;
}

function EditCombatant({ combatant }: { combatant: Combatant }) {
  const { data, dispatch } = useEncounter();

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={dismissKeyboardMode}
      automaticallyAdjustKeyboardInsets
    >
      <Stack.Screen options={{ title: combatant.name }} />

      <HpAdjuster combatant={combatant} dispatch={dispatch} />

      {data.role === "player" ? (
        <InitiativeSetter combatant={combatant} dispatch={dispatch} />
      ) : null}

      <View style={styles.section}>
        <Text style={styles.heading} accessibilityRole="header">
          Conditions
        </Text>
        {combatant.conditions.length > 0 ? (
          <View style={styles.badges}>
            {combatant.conditions.map((condition) => (
              <ConditionBadge key={condition.name} condition={condition} />
            ))}
          </View>
        ) : (
          <Text style={styles.none}>None</Text>
        )}
        <Button
          label="Edit conditions"
          variant="secondary"
          onPress={() =>
            router.push({ pathname: "/combatant/[id]/conditions", params: { id: combatant.id } })
          }
        />
      </View>

      {data.role === "dm" ? <DmDetails combatant={combatant} /> : null}
    </ScrollView>
  );
}

/** Name, AC, max HP and removing them, which only the DM can do. */
function DmDetails({ combatant }: { combatant: Combatant }) {
  const { dispatch } = useDmEncounter();
  const form = useCombatantForm(combatantToForm(combatant));

  const save = () => {
    const values = form.submit();

    if (!values) {
      return;
    }

    dispatch({ type: "updateCombatant", id: combatant.id, changes: values });
    closeModal();
  };

  return (
    <>
      {combatant.kind === "pc" ? <PartySection combatant={combatant} /> : null}

      <View style={styles.section}>
        <Text style={styles.heading} accessibilityRole="header">
          Details
        </Text>
        <CombatantForm form={form} />
        <Button label="Save changes" onPress={save} />
      </View>

      <ConfirmButton
        label="Remove from encounter"
        confirmLabel={`Tap again to remove ${combatant.name}`}
        onConfirm={() => {
          closeModal();
          dispatch({ type: "removeCombatant", id: combatant.id });
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.xl },
  section: { gap: spacing.lg },
  heading: { fontSize: 20, fontWeight: "700", color: colors.text },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  none: { fontSize: 15, color: colors.textMuted },
});
