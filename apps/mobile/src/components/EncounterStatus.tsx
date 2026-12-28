import { StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Button } from "@/components/Button";
import { ConfirmButton } from "@/components/ConfirmButton";
import { ErrorText } from "@/components/ErrorText";
import { colors, spacing } from "@/constants/theme";
import { useTask } from "@/hooks/useApiData";
import { useDmEncounter, useSwitcher } from "@/state/AppDataProvider";

/** Tells the DM whether players can see this encounter, and leads to the rest of the campaign. */
export function EncounterStatus() {
  const { isLive } = useDmEncounter();
  const { encounterId, goLive } = useSwitcher();
  const task = useTask();

  return (
    <View style={styles.status}>
      <View style={styles.row}>
        <Text style={styles.text}>
          {isLive ? "Players can see this encounter" : "Only you can see this encounter"}
        </Text>
        <Button label="Campaign" variant="text" onPress={() => router.push("/campaign")} />
      </View>
      {isLive ? null : (
        // Two taps, because a slip would give the fight away.
        <ConfirmButton
          label="Show to players"
          confirmLabel="Tap again to show it to players"
          onConfirm={() => task.run(() => goLive(encounterId))}
        />
      )}
      <ErrorText message={task.error} />
    </View>
  );
}

const styles = StyleSheet.create({
  status: { gap: spacing.sm },
  row: { flexDirection: "row", alignItems: "center" },
  text: { flex: 1, fontSize: 15, color: colors.textMuted },
});
