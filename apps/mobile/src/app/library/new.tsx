import { useState } from "react";
import { ScrollView, StyleSheet } from "react-native";
import { randomUUID } from "expo-crypto";
import { useLocalSearchParams } from "expo-router";
import { emptyCharacterForm, type CombatantKind } from "@initiative/shared";
import { CharacterForm, useCharacterForm } from "@/components/CharacterForm";
import { HeaderSaveButton } from "@/components/SaveButton";
import { SegmentedControl } from "@/components/SegmentedControl";
import { characterKindOptions } from "@/constants/characterKinds";
import { dismissKeyboardMode } from "@/constants/keyboards";
import { colors, spacing } from "@/constants/theme";
import { useRoster } from "@/state/AppDataProvider";
import { closeModal } from "@/utils/navigation";

export default function NewCharacterScreen() {
  const params = useLocalSearchParams<{ kind?: string }>();
  const [kind, setKind] = useState<CombatantKind>(params.kind === "npc" ? "npc" : "pc");
  const { dispatch } = useRoster();
  const form = useCharacterForm(emptyCharacterForm());

  const save = () => {
    const values = form.submit();

    if (!values) {
      return;
    }

    dispatch({ type: "addCharacter", character: { id: randomUUID(), kind, ...values } });
    closeModal();
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={dismissKeyboardMode}
      automaticallyAdjustKeyboardInsets
    >
      <HeaderSaveButton onPress={save} />

      <SegmentedControl
        label="Save under"
        options={characterKindOptions}
        value={kind}
        onChange={setKind}
      />
      <CharacterForm form={form} autoFocusName />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.xl },
});
