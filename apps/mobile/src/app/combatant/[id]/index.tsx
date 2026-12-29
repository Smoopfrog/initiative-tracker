import { useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from "react-native";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { combatantToForm, type Combatant, type CombatantChanges } from "@initiative/shared";
import { Button } from "@/components/Button";
import { CombatantForm, useCombatantForm } from "@/components/CombatantForm";
import { ConditionBadge } from "@/components/ConditionBadge";
import { ConfirmButton } from "@/components/ConfirmButton";
import { HpAdjuster } from "@/components/HpAdjuster";
import { InitiativeSetter } from "@/components/InitiativeSetter";
import { MissingItem } from "@/components/MissingItem";
import { PartySection } from "@/components/PartySection";
import { SaveButton } from "@/components/SaveButton";
import { dismissKeyboardMode } from "@/constants/keyboards";
import { colors, spacing } from "@/constants/theme";
import { useDmEncounter, useEditableCombatant, useEncounter } from "@/state/AppDataProvider";
import { changedFields } from "@/utils/changedFields";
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
  const scrollView = useRef<ScrollViewInstance>(null);

  return (
    <ScrollView
      ref={scrollView}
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

      {data.role === "dm" ? (
        <DmDetails
          combatant={combatant}
          scrollTo={(y) => scrollView.current?.scrollTo({ y, animated: true })}
        />
      ) : null}
    </ScrollView>
  );
}

interface DmDetailsProps {
  combatant: Combatant;
  scrollTo: (y: number) => void;
}

/** Name, AC, max HP and removing them, which only the DM can do. */
function DmDetails({ combatant, scrollTo }: DmDetailsProps) {
  const { dispatch } = useDmEncounter();
  const [original] = useState(combatant);
  const detailsTop = useRef(0);
  const form = useCombatantForm(combatantToForm(combatant));

  const save = () => {
    const values = form.submit();

    if (!values) {
      // The checkmark is always in view, but the form with the problem may not be.
      scrollTo(detailsTop.current);
      return;
    }

    // Leaves alone anything that changed meanwhile, like a player setting their initiative.
    const changes = changedFields<CombatantChanges>(original, values);

    if (Object.keys(changes).length > 0) {
      dispatch({ type: "updateCombatant", id: combatant.id, changes });
    }

    closeModal();
  };

  return (
    <>
      <Stack.Screen options={{ headerRight: () => <SaveButton onPress={save} /> }} />

      {combatant.kind === "pc" ? <PartySection combatant={combatant} /> : null}

      <View
        style={styles.section}
        onLayout={({ nativeEvent }) => {
          detailsTop.current = nativeEvent.layout.y;
        }}
      >
        <Text style={styles.heading} accessibilityRole="header">
          Details
        </Text>
        <CombatantForm form={form} />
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
