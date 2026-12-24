import { ScrollView, StyleSheet } from "react-native";
import { randomUUID } from "expo-crypto";
import { emptyCharacterForm } from "@initiative/shared";
import { Button } from "@/components/Button";
import { CharacterForm, useCharacterForm } from "@/components/CharacterForm";
import { colors, spacing } from "@/constants/theme";
import { useRoster } from "@/state/AppDataProvider";
import { closeModal } from "@/utils/navigation";

export default function NewCharacterScreen() {
  const { dispatch } = useRoster();
  const form = useCharacterForm(emptyCharacterForm());

  const save = () => {
    const values = form.submit();

    if (!values) {
      return;
    }

    dispatch({ type: "addCharacter", character: { id: randomUUID(), kind: "pc", ...values } });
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
      <CharacterForm form={form} autoFocusName />
      <Button label="Save to party" onPress={save} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.xl },
});
