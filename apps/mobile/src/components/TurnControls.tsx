import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { encounterReducer, upNext } from "@initiative/shared";
import { Button } from "@/components/Button";
import { ConfirmButton } from "@/components/ConfirmButton";
import { colors, spacing } from "@/constants/theme";
import { useDmEncounter } from "@/state/AppDataProvider";

/** Round counter and start / previous / next / end buttons, pinned to the bottom. */
export function TurnControls() {
  const { state, dispatch } = useDmEncounter();
  const insets = useSafeAreaInsets();

  const inCombat = state.round > 0;
  const active = state.combatants.find((c) => c.id === state.activeCombatantId);
  const next = upNext(state);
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
          <ConfirmButton
            label="End combat"
            confirmLabel="Tap again to end"
            variant="text"
            onConfirm={() => dispatch({ type: "endCombat" })}
          />
        )}
      </View>

      {inCombat && active && (
        <View style={styles.turnRow}>
          <Text style={styles.turn} numberOfLines={1}>
            {`${active.name}'s turn`}
          </Text>
          {next && (
            <Text style={styles.next} numberOfLines={1}>
              {`Next: ${next.name}`}
            </Text>
          )}
        </View>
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
            style={styles.nextButton}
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
  turnRow: { flexDirection: "row", justifyContent: "space-between", gap: spacing.md },
  turn: { flexShrink: 1, fontSize: 15, fontWeight: "600", color: colors.text },
  next: { flexShrink: 1, fontSize: 15, color: colors.textMuted },
  buttons: { flexDirection: "row", gap: spacing.md },
  back: { flex: 1 },
  nextButton: { flex: 2 },
});
