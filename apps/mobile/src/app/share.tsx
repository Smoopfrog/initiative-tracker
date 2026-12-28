import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/Button";
import { ConfirmButton } from "@/components/ConfirmButton";
import { ErrorText } from "@/components/ErrorText";
import { colors, radius, spacing } from "@/constants/theme";
import { useApiData, useTask } from "@/hooks/useApiData";
import { useRoster, useSwitcher } from "@/state/AppDataProvider";

interface Sharing {
  joinCode: string | null;
  members: { id: string; username: string; characterId: string | null }[];
}

/** For the DM: the join code, and who has joined. */
export default function ShareScreen() {
  const { encounterId, request } = useSwitcher();
  const { state: roster } = useRoster();
  const { data, error, reload } = useApiData<Sharing>(`/encounters/${encounterId}/sharing`);
  const task = useTask();

  const newCode = () =>
    task.run(async () => {
      await request(`/encounters/${encounterId}/join-code`, { method: "POST" });
      await reload();
    });

  const remove = (userId: string) =>
    task.run(async () => {
      await request(`/encounters/${encounterId}/members/${userId}`, { method: "DELETE" });
      await reload();
    });

  const playing = (characterId: string | null) => {
    const character = roster.characters.find((c) => c.id === characterId);
    return character ? `Playing ${character.name}` : "Hasn't picked a character";
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.text}>
        Players see the turn order and every player character. They can change only their own
        character&apos;s HP, conditions and initiative, and never see a monster&apos;s HP or AC.
      </Text>

      {data ? (
        <>
          <View style={styles.card}>
            {data.joinCode ? (
              <>
                <Text style={styles.text}>Join code</Text>
                <Text
                  style={styles.code}
                  selectable
                  // Read out letter by letter.
                  accessibilityLabel={`Join code ${[...data.joinCode].join(" ")}`}
                >
                  {data.joinCode.replace(/(.{4})/, "$1 ")}
                </Text>
                <Text style={styles.text}>
                  Players create an account, tap Library, then “Join or switch encounter”, and enter this.
                </Text>
                <ConfirmButton
                  label="Get a new code"
                  confirmLabel="The old code will stop working. Tap again"
                  onConfirm={newCode}
                />
              </>
            ) : (
              <Button label="Create join code" onPress={newCode} disabled={task.busy} />
            )}
          </View>

          <Text style={styles.heading} accessibilityRole="header">
            Players
          </Text>
          {data.members.length === 0 ? <Text style={styles.text}>Nobody has joined yet.</Text> : null}
          {data.members.map((member) => (
            <View key={member.id} style={styles.card}>
              <View>
                <Text style={styles.name}>{member.username}</Text>
                <Text style={styles.text}>{playing(member.characterId)}</Text>
              </View>
              <ConfirmButton
                label="Remove"
                confirmLabel={`Tap again to remove ${member.username}`}
                onConfirm={() => remove(member.id)}
              />
            </View>
          ))}
          {data.members.length > 0 ? (
            <Text style={styles.text}>Removing someone also changes the join code.</Text>
          ) : null}
        </>
      ) : null}

      <ErrorText message={task.error ?? error} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.lg },
  card: {
    gap: spacing.md,
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
  },
  heading: { fontSize: 20, fontWeight: "700", color: colors.text },
  name: { fontSize: 18, fontWeight: "600", color: colors.text },
  text: { fontSize: 15, color: colors.textMuted },
  code: {
    fontSize: 34,
    fontWeight: "700",
    letterSpacing: 3,
    color: colors.text,
    fontVariant: ["tabular-nums"],
  },
});
