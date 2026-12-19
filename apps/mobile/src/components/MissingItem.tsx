import { StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/Button";
import { colors, spacing } from "@/constants/theme";
import { closeModal } from "@/utils/navigation";

/** Shown when a screen's id doesn't match anything (removed, or a stale link). */
export function MissingItem({ message }: { message: string }) {
  return (
    <View style={styles.container}>
      <Text style={styles.text}>{message}</Text>
      <Button label="Go back" variant="secondary" onPress={closeModal} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.lg,
    padding: spacing.lg,
    backgroundColor: colors.background,
  },
  text: { fontSize: 16, color: colors.textMuted },
});
