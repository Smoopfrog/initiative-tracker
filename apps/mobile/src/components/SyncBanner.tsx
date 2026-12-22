import { StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/Button";
import { colors, spacing } from "@/constants/theme";
import { useSyncStatus } from "@/state/AppDataProvider";

/** Says when changes aren't reaching the server. Shows nothing when all is well. */
export function SyncBanner() {
  const { offline, problem, retry, dismissProblem } = useSyncStatus();

  if (offline) {
    return (
      <Banner
        text="Can't reach the server. Keep the app open and your changes will be saved when it's back."
        action="Retry"
        onPress={retry}
      />
    );
  }

  return problem ? (
    <Banner
      text={`Your last change wasn't saved. ${problem}. This is the latest.`}
      action="OK"
      onPress={dismissProblem}
    />
  ) : null;
}

function Banner({ text, action, onPress }: { text: string; action: string; onPress: () => void }) {
  return (
    <View style={styles.banner} accessibilityRole="alert">
      <Text style={styles.text}>{text}</Text>
      <Button label={action} variant="text" onPress={onPress} />
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: spacing.lg,
    backgroundColor: colors.warningBackground,
  },
  text: { flex: 1, fontSize: 14, color: colors.text, paddingVertical: spacing.sm },
});
