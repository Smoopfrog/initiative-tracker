import { ScrollView, StyleSheet, Text } from "react-native";
import { router, Stack } from "expo-router";
import { Button } from "@/components/Button";
import { CharacterRow } from "@/components/CharacterRow";
import { ErrorText } from "@/components/ErrorText";
import { colors, spacing } from "@/constants/theme";
import { useMyCharacters } from "@/hooks/useMyCharacters";

const addNew = () => router.push("/characters/new");

/** The characters this user plays. They belong to them, not to a campaign. */
export default function MyCharactersScreen() {
  const { characters, error } = useMyCharacters();

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Button label="Add" variant="text" accessibilityLabel="Create a character" onPress={addNew} />
          ),
        }}
      />
      <Text style={styles.text}>
        The characters you play. Bring the same one to as many campaigns as you like.
      </Text>
      {characters?.map((character) => (
        <CharacterRow
          key={character.id}
          character={character}
          note={
            character.campaigns.length > 0
              ? `Playing in ${character.campaigns.join(", ")}`
              : "Not in a campaign yet"
          }
          onPress={() =>
            router.push({ pathname: "/characters/[id]", params: { id: character.id } })
          }
        />
      ))}
      {characters?.length === 0 ? <Button label="Create a character" onPress={addNew} /> : null}
      <ErrorText message={error} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.md },
  text: { fontSize: 15, color: colors.textMuted },
});
