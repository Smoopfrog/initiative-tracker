import { useState } from "react";
import { ScrollView, StyleSheet, Text } from "react-native";
import { randomUUID } from "expo-crypto";
import { router, useLocalSearchParams } from "expo-router";
import { emptyCharacterForm } from "@initiative/shared";
import { CharacterForm, useCharacterForm } from "@/components/CharacterForm";
import { ErrorText } from "@/components/ErrorText";
import { HeaderSaveButton } from "@/components/SaveButton";
import { dismissKeyboardMode } from "@/constants/keyboards";
import { colors, spacing } from "@/constants/theme";
import { useTask } from "@/hooks/useApiData";
import { useEncounter, useSwitcher } from "@/state/AppDataProvider";
import { closeModal } from "@/utils/navigation";

/** Creates one of the user's own characters. With `?play=1`, also plays it in the open campaign. */
export default function CreateCharacterScreen() {
  const params = useLocalSearchParams<{ play?: string }>();
  const { campaignId, request } = useSwitcher();
  const { data } = useEncounter();
  const play = params.play === "1" && data.role === "player";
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
      await request(`/my-characters/${id}`, { method: "PUT", body: values });

      if (play) {
        // They show up in the fight over the live connection.
        await request(`/campaigns/${campaignId}/my-character`, {
          method: "PUT",
          body: { characterId: id },
        });
        router.dismissTo("/");
      } else {
        closeModal();
      }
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
        {play
          ? "You'll play them in this campaign, starting with the current fight. You can bring them to other campaigns too."
          : "To play them, open a campaign you've joined and pick them there."}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.xl },
  text: { fontSize: 15, color: colors.textMuted },
});
