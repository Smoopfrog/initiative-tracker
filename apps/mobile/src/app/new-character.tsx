import { useState } from "react";
import { ScrollView, StyleSheet, Text } from "react-native";
import { randomUUID } from "expo-crypto";
import { router } from "expo-router";
import { emptyCharacterForm } from "@initiative/shared";
import { CharacterForm, useCharacterForm } from "@/components/CharacterForm";
import { ErrorText } from "@/components/ErrorText";
import { HeaderSaveButton } from "@/components/SaveButton";
import { dismissKeyboardMode } from "@/constants/keyboards";
import { colors, spacing } from "@/constants/theme";
import { useTask } from "@/hooks/useApiData";
import { useSwitcher } from "@/state/AppDataProvider";

/** A player makes their own character, and starts playing it. */
export default function CreateCharacterScreen() {
  const { campaignId, request } = useSwitcher();
  const form = useCharacterForm(emptyCharacterForm());
  const task = useTask();
  // The same on every try, so saving again after a lost answer doesn't make a second one.
  const [id] = useState(randomUUID);

  const save = () => {
    const values = form.submit();

    if (!values) {
      return;
    }

    void task.run(async () => {
      // They show up in the fight over the live connection.
      await request(`/campaigns/${campaignId}/my-character`, {
        method: "POST",
        body: { id, ...values },
      });
      router.dismissTo("/");
    });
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
      <CharacterForm form={form} autoFocusName />
      <ErrorText message={task.error} />
      <Text style={styles.text}>
        They join your DM&apos;s party and the current fight, and you play them from now on.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.xl },
  text: { fontSize: 15, color: colors.textMuted },
});
