import { StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Button } from "@/components/Button";
import { ErrorText } from "@/components/ErrorText";
import { colors, spacing } from "@/constants/theme";
import { useTask } from "@/hooks/useApiData";
import { useSwitcher } from "@/state/AppDataProvider";

interface PlayerSetupProps {
  hasCharacter: boolean;
  /** Whether the DM lets players bring characters themselves. */
  canAdd: boolean;
}

/** What a player still has to do before they're in the fight. */
export function PlayerSetup({ hasCharacter, canAdd }: PlayerSetupProps) {
  const { campaignId, request } = useSwitcher();
  const task = useTask();

  if (!hasCharacter) {
    return (
      <View style={styles.content}>
        <Button label="Pick your character" onPress={() => router.push("/character")} />
        {canAdd ? (
          <Button
            label="Create a character"
            variant="secondary"
            onPress={() => router.push({ pathname: "/characters/new", params: { play: "1" } })}
          />
        ) : null}
      </View>
    );
  }

  // Their combatant arrives over the live connection.
  const join = () =>
    task.run(() =>
      request(`/campaigns/${campaignId}/my-character/join-fight`, { method: "POST" })
    );

  return (
    <View style={styles.content}>
      <Text style={styles.text}>
        {canAdd
          ? "Your character isn't in this fight yet."
          : "Your DM hasn't added your character to this fight yet."}
      </Text>
      {canAdd ? <Button label="Join this fight" disabled={task.busy} onPress={join} /> : null}
      <ErrorText message={task.error} />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.md },
  text: { color: colors.textMuted, fontSize: 16 },
});
