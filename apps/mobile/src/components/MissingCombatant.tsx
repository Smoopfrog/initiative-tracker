import { StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/Button";
import { colors, spacing } from "@/constants/theme";
import { closeModal } from "@/utils/navigation";

/** Shown when a screen's combatant id isn't in the encounter (removed, or a stale link). */
export function MissingCombatant() {
  return (
    <View style={styles.container}>
      <Text style={styles.text}>This combatant isn&apos;t in the encounter.</Text>
      <Button label="Back to encounter" variant="secondary" onPress={closeModal} />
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
