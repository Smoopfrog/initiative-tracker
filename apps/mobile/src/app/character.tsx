import { router } from "expo-router";
import { ScrollView, StyleSheet, Text } from "react-native";
import { Button } from "@/components/Button";
import { ChoiceRow } from "@/components/ChoiceRow";
import { ErrorText } from "@/components/ErrorText";
import { colors, spacing } from "@/constants/theme";
import { useApiData, useTask } from "@/hooks/useApiData";
import { useEncounter, useSwitcher } from "@/state/AppDataProvider";
import { closeModal } from "@/utils/navigation";

interface Playable {
  characters: { id: string; name: string; player: string | null }[];
}

/** A player picks who they're playing, from the characters in the DM's library. */
export default function PickCharacterScreen() {
  const { campaignId, request } = useSwitcher();
  const { data: app } = useEncounter();
  const { data, error } = useApiData<Playable>(`/campaigns/${campaignId}/characters`);
  const task = useTask();
  const mine = app.role === "player" ? app.characterId : null;
  const canCreate = app.role === "player" && app.canEditStats;

  // The new view of the fight arrives over the live connection.
  const pick = (characterId: string | null) =>
    task.run(async () => {
      await request(`/campaigns/${campaignId}/my-character`, {
        method: "PUT",
        body: { characterId },
      });
      closeModal();
    });

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.text}>
        This is the character you can change. Tap them in the fight to open their page.
      </Text>
      {data?.characters.map(({ id, name, player }) => (
        <ChoiceRow
          key={id}
          title={name}
          details={player && id !== mine ? `Played by ${player}` : undefined}
          selected={id === mine}
          disabled={task.busy || (player !== null && id !== mine)}
          onPress={() => pick(id)}
        />
      ))}
      {data?.characters.length === 0 ? (
        <Text style={styles.text}>
          {canCreate
            ? "No characters to pick yet."
            : "No characters to pick yet. Ask your DM to add yours to their Library."}
        </Text>
      ) : null}
      {canCreate ? (
        <Button
          label="Create a character"
          variant="secondary"
          onPress={() => router.push("/new-character")}
        />
      ) : null}
      {mine ? (
        <ChoiceRow
          title="Nobody"
          details="Lets someone else pick your character"
          selected={false}
          disabled={task.busy}
          onPress={() => pick(null)}
        />
      ) : null}
      <ErrorText message={task.error ?? error} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.md },
  text: { fontSize: 15, color: colors.textMuted },
});
