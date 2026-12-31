import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { characterToForm, type Character, type CharacterDetails } from "@initiative/shared";
import { CharacterForm, useCharacterForm } from "@/components/CharacterForm";
import { ConfirmButton } from "@/components/ConfirmButton";
import { MissingItem } from "@/components/MissingItem";
import { HeaderSaveButton } from "@/components/SaveButton";
import { dismissKeyboardMode } from "@/constants/keyboards";
import { colors, spacing } from "@/constants/theme";
import { useRoster } from "@/state/AppDataProvider";
import { changedFields } from "@/utils/changedFields";
import { characterStats } from "@/utils/characterStats";
import { closeModal } from "@/utils/navigation";

export default function EditCharacterScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state } = useRoster();
  const character = state.characters.find((c) => c.id === id);

  if (!character) {
    return <MissingItem message="This character isn't in your library." />;
  }

  if (character.player) {
    return <PlayersCharacter character={character} player={character.player} />;
  }

  // Keyed by id so the form starts fresh for each character.
  return <EditCharacter key={character.id} character={character} />;
}

/** One a player made. It's in their other campaigns too, so only they can change it. */
function PlayersCharacter({ character, player }: { character: Character; player: string }) {
  return (
    <View style={[styles.screen, styles.content]}>
      <Stack.Screen options={{ title: character.name }} />
      <Text style={styles.stats}>{characterStats(character)}</Text>
      <Text style={styles.note}>
        This is {player}&apos;s own character, so only {player} can change these. You can still change{" "}
        {character.name} in a fight, which only affects that fight.
      </Text>
    </View>
  );
}

function EditCharacter({ character }: { character: Character }) {
  const { dispatch } = useRoster();
  const [original] = useState(character);
  const form = useCharacterForm(characterToForm(character));

  const save = () => {
    const values = form.submit();

    if (!values) {
      return;
    }

    // Leaves alone anything the player has changed meanwhile.
    const changes = changedFields<CharacterDetails>(original, values);

    if (Object.keys(changes).length > 0) {
      dispatch({ type: "updateCharacter", id: character.id, changes });
    }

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
      <Stack.Screen options={{ title: character.name }} />
      <HeaderSaveButton onPress={save} />

      <CharacterForm form={form} />

      <Text style={styles.note}>
        Changes apply the next time {character.name} is added to a fight. Anyone already in one keeps
        their current stats.
      </Text>

      <ConfirmButton
        label="Remove from library"
        confirmLabel={`Tap again to remove ${character.name}`}
        onConfirm={() => {
          closeModal();
          dispatch({ type: "removeCharacter", id: character.id });
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.xl },
  stats: { fontSize: 18, fontWeight: "600", color: colors.text },
  note: { fontSize: 14, color: colors.textMuted },
});
