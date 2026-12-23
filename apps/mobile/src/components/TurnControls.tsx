import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { encounterReducer } from "@initiative/shared";
import { Button } from "@/components/Button";
import { colors, spacing } from "@/constants/theme";
import { useDmEncounter } from "@/state/AppDataProvider";

/** Round counter and start / previous / next / end buttons, pinned to the bottom. */
export function TurnControls() {
  const { state, dispatch } = useDmEncounter();
  const insets = useSafeAreaInsets();

  const inCombat = state.round > 0;
  const active = state.combatants.find((c) => c.id === state.activeCombatantId);
  // The reducer returns the same state when an action can't apply,
  // so this is true on the very first turn of combat.
  const canGoBack = encounterReducer(state, { type: "previousTurn" }) !== state;

  return (
    <View style={[styles.container, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
      <View style={styles.statusRow}>
        <Text style={styles.round} accessibilityRole="header">
          {inCombat ? `Round ${state.round}` : "Combat not started"}
        </Text>
        {inCombat && (
          <Button
            label="End combat"
            variant="text"
            onPress={() => dispatch({ type: "endCombat" })}
          />
        )}
      </View>

      {inCombat && active && (
        <Text style={styles.turn} numberOfLines={1}>
          {`${active.name}'s turn`}
        </Text>
      )}

      {inCombat ? (
        <View style={styles.buttons}>
          <Button
            label="Back"
            variant="secondary"
            accessibilityLabel="Previous turn"
            disabled={!canGoBack}
            onPress={() => dispatch({ type: "previousTurn" })}
            style={styles.back}
          />
          <Button
            label="Next turn"
            onPress={() => dispatch({ type: "nextTurn" })}
            style={styles.next}
          />
        </View>
      ) : (
        <Button
          label="Start combat"
          disabled={state.combatants.length === 0}
          onPress={() => dispatch({ type: "startCombat" })}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 48,
  },
  round: { fontSize: 20, fontWeight: "700", color: colors.text },
  turn: { fontSize: 15, color: colors.textMuted },
  buttons: { flexDirection: "row", gap: spacing.md },
  back: { flex: 1 },
  next: { flex: 2 },
});
