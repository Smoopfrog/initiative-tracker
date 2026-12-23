import { ScrollView, StyleSheet } from "react-native";
import { randomUUID } from "expo-crypto";
import { emptyCombatantForm } from "@initiative/shared";
import { Button } from "@/components/Button";
import { CombatantForm, useCombatantForm } from "@/components/CombatantForm";
import { colors, spacing } from "@/constants/theme";
import { useDmEncounter } from "@/state/AppDataProvider";
import { closeModal } from "@/utils/navigation";

export default function NewCombatantScreen() {
  const { dispatch } = useDmEncounter();
  const form = useCombatantForm(emptyCombatantForm());

  const save = () => {
    const values = form.submit();

    if (!values) {
      return;
    }

    dispatch({ type: "addCombatant", combatant: { id: randomUUID(), ...values } });
    closeModal();
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      automaticallyAdjustKeyboardInsets
    >
      <CombatantForm form={form} autoFocusName />
      <Button label="Add to encounter" onPress={save} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.xl },
});
