import { ScrollView, StyleSheet, Text } from "react-native";
import { router } from "expo-router";
import { Button } from "@/components/Button";
import { ChoiceRow } from "@/components/ChoiceRow";
import { ErrorText } from "@/components/ErrorText";
import { colors, spacing } from "@/constants/theme";
import { useApiData, useTask } from "@/hooks/useApiData";
import { useMyCharacters } from "@/hooks/useMyCharacters";
import { useEncounter, useSwitcher } from "@/state/AppDataProvider";
import { characterStats } from "@/utils/characterStats";
import { closeModal } from "@/utils/navigation";

interface Party {
  characters: { id: string; name: string; player: string | null }[];
}

/** A player picks who they're playing in this campaign: their own, or one of the DM's. */
export default function PickCharacterScreen() {
  const { campaignId, request } = useSwitcher();
  const { data: app } = useEncounter();
  const own = useMyCharacters();
  const party = useApiData<Party>(`/campaigns/${campaignId}/characters`);
  const task = useTask();
  const playing = app.role === "player" ? app.characterId : null;
  const canBring = app.role === "player" && app.canEditStats;

  // The new view of the fight arrives over the live connection.
  const pick = (characterId: string | null) =>
    task.run(async () => {
      if (characterId !== playing) {
        await request(`/campaigns/${campaignId}/my-character`, {
          method: "PUT",
          body: { characterId },
        });
      }

      closeModal();
    });

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.heading} accessibilityRole="header">
        Your characters
      </Text>
      <Text style={styles.text}>
        {canBring
          ? "Pick one to bring them into this campaign and its current fight."
          : "Your DM manages the characters in this campaign, so you can't bring your own."}
      </Text>
      {own.characters?.map((character) => (
        <ChoiceRow
          key={character.id}
          title={character.name}
          details={characterStats(character)}
          selected={character.id === playing}
          disabled={task.busy || (!canBring && character.id !== playing)}
          onPress={() => pick(character.id)}
        />
      ))}
      {canBring ? (
        <Button
          label="Create a character"
          variant="secondary"
          onPress={() => router.push({ pathname: "/characters/new", params: { play: "1" } })}
        />
      ) : null}

      {party.data && party.data.characters.length > 0 ? (
        <Text style={styles.heading} accessibilityRole="header">
          From your DM
        </Text>
      ) : null}
      {party.data?.characters.map(({ id, name, player }) => (
        <ChoiceRow
          key={id}
          title={name}
          details={player && id !== playing ? `Played by ${player}` : undefined}
          selected={id === playing}
          disabled={task.busy || (player !== null && id !== playing)}
          onPress={() => pick(id)}
        />
      ))}
      {!canBring && party.data?.characters.length === 0 ? (
        <Text style={styles.text}>Ask your DM to add your character to their Library.</Text>
      ) : null}
      {playing ? (
        <ChoiceRow
          title="Nobody"
          details="Stop playing your character in this campaign"
          selected={false}
          disabled={task.busy}
          onPress={() => pick(null)}
        />
      ) : null}
      <ErrorText message={task.error ?? own.error ?? party.error} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.md },
  heading: { fontSize: 20, fontWeight: "700", color: colors.text, marginTop: spacing.sm },
  text: { fontSize: 15, color: colors.textMuted },
});
