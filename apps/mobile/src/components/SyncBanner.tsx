import { StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/Button";
import { colors, spacing } from "@/constants/theme";
import { useSyncStatus } from "@/state/AppDataProvider";

/** Says when changes aren't getting through. Shows nothing when all is well. */
export function SyncBanner() {
  const { isLive, offline, problem, retry, dismissProblem } = useSyncStatus();

  if (offline) {
    return (
      <Banner
        text="Can't reach the server. Keep the app open and your changes will be saved when it's back."
        action="Retry"
        onPress={retry}
      />
    );
  }

  if (problem) {
    return (
      <Banner
        text={`Your last change wasn't saved. ${problem}. This is the latest.`}
        action="OK"
        onPress={dismissProblem}
      />
    );
  }

  return isLive ? null : (
    <Banner text="Reconnecting. Changes from other people may be missing until then." />
  );
}

interface BannerProps {
  text: string;
  action?: string;
  onPress?: () => void;
}

function Banner({ text, action, onPress }: BannerProps) {
  return (
    <View style={styles.banner} accessibilityRole="alert">
      <Text style={styles.text}>{text}</Text>
      {action && onPress ? <Button label={action} variant="text" onPress={onPress} /> : null}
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
