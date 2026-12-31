import { useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { characterToForm, type CharacterDetails } from "@initiative/shared";
import { CharacterForm, useCharacterForm } from "@/components/CharacterForm";
import { ConfirmButton } from "@/components/ConfirmButton";
import { ErrorText } from "@/components/ErrorText";
import { MissingItem } from "@/components/MissingItem";
import { HeaderSaveButton } from "@/components/SaveButton";
import { dismissKeyboardMode } from "@/constants/keyboards";
import { colors, spacing } from "@/constants/theme";
import { useTask } from "@/hooks/useApiData";
import { useMyCharacters, type MyCharacter } from "@/hooks/useMyCharacters";
import { useSwitcher } from "@/state/AppDataProvider";
import { changedFields } from "@/utils/changedFields";
import { closeModal } from "@/utils/navigation";

export default function EditMyCharacterScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { characters, error } = useMyCharacters();
  const character = characters?.find((c) => c.id === id);

  if (character) {
    // Keyed by id so the form starts fresh for each character.
    return <EditMyCharacter key={character.id} character={character} />;
  }

  return characters || error ? (
    <MissingItem message={error ?? "This character doesn't exist anymore."} />
  ) : (
    <ActivityIndicator style={styles.loading} color={colors.primary} accessibilityLabel="Loading" />
  );
}

function EditMyCharacter({ character }: { character: MyCharacter }) {
  const { request } = useSwitcher();
  const [original] = useState(character);
  const form = useCharacterForm(characterToForm(character));
  const task = useTask();
  const path = `/characters/${character.id}`;

  const save = () => {
    const values = form.submit();

    if (!values) {
      return;
    }

    const changes = changedFields<CharacterDetails>(original, values);

    void task.run(async () => {
      if (Object.keys(changes).length > 0) {
        await request(path, { method: "PATCH", body: changes });
      }

      closeModal();
    });
  };

  const remove = () =>
    task.run(async () => {
      await request(path, { method: "DELETE" });
      closeModal();
    });

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={dismissKeyboardMode}
      automaticallyAdjustKeyboardInsets
    >
      <Stack.Screen options={{ title: character.name }} />
      <HeaderSaveButton onPress={save} />
      <CharacterForm form={form} />
      <ErrorText message={task.error} />
      <Text style={styles.text}>
        Changes apply the next time {character.name} joins a fight. To change them in one that&apos;s
        already going, tap them there.
      </Text>
      <ConfirmButton
        label="Delete character"
        confirmLabel={`Tap again to delete ${character.name} everywhere`}
        onConfirm={remove}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.xl },
  loading: { flex: 1, backgroundColor: colors.background },
  text: { fontSize: 14, color: colors.textMuted },
});
