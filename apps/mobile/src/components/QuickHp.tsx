import { KeyboardAvoidingView, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/Button";
import { HpAdjuster } from "@/components/HpAdjuster";
import { colors, radius, spacing } from "@/constants/theme";
import { useEditableCombatant, useEncounter } from "@/state/AppDataProvider";

interface QuickHpProps {
  combatantId: string;
  onClose: () => void;
}

/** Changes one combatant's HP in a small panel over the fight, then gets out of the way. */
export function QuickHp({ combatantId, onClose }: QuickHpProps) {
  const { dispatch } = useEncounter();
  // Looked up here, so it shows changes from others, and goes away if the combatant does.
  const combatant = useEditableCombatant(combatantId);

  if (!combatant) {
    return null;
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={styles.screen}>
        <Pressable
          style={styles.backdrop}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close HP panel"
        />
        <View style={styles.panel}>
          <View style={styles.header}>
            <Text style={styles.name} numberOfLines={1} accessibilityRole="header">
              {combatant.name}
            </Text>
            <Button label="Cancel" variant="text" onPress={onClose} />
          </View>
          <HpAdjuster combatant={combatant} dispatch={dispatch} autoFocus onApplied={onClose} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: "center", alignItems: "center", padding: spacing.lg },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(0, 0, 0, 0.35)" },
  panel: {
    width: "100%",
    maxWidth: 420,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    overflow: "hidden",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingLeft: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  name: { flexShrink: 1, fontSize: 17, fontWeight: "700", color: colors.text },
});
