import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { isPlayedBy, upNext, type PlayerEncounterState } from "@initiative/shared";
import { colors, spacing } from "@/constants/theme";

interface PlayerTurnBarProps {
  state: PlayerEncounterState;
  characterId: string | null;
}

/** The round and whose turn it is, pinned to the bottom. Only the DM can change them. */
export function PlayerTurnBar({ state, characterId }: PlayerTurnBarProps) {
  const insets = useSafeAreaInsets();
  const active = state.combatants.find((c) => c.id === state.activeCombatantId);
  const isMyTurn = active !== undefined && isPlayedBy(active, characterId);

  const next = upNext(state);
  const isNext = next !== null && isPlayedBy(next, characterId);

  return (
    <View
      style={[
        styles.container,
        isMyTurn && styles.myTurn,
        { paddingBottom: Math.max(insets.bottom, spacing.lg) },
      ]}
      aria-live="polite"
    >
      <Text style={styles.round} accessibilityRole="header">
        {state.round > 0 ? `Round ${state.round}` : "Combat not started"}
      </Text>
      {active ? (
        <View style={styles.turnRow}>
          <Text style={isMyTurn ? styles.yours : styles.turn} numberOfLines={1}>
            {isMyTurn ? "It's your turn!" : `${active.name}'s turn`}
          </Text>
          {next ? (
            <Text style={isNext ? styles.yours : styles.next} numberOfLines={1}>
              {isNext ? "You're next" : `Next: ${next.name}`}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  myTurn: { backgroundColor: colors.activeBackground },
  round: { fontSize: 20, fontWeight: "700", color: colors.text },
  turnRow: { flexDirection: "row", justifyContent: "space-between", gap: spacing.md },
  turn: { flexShrink: 1, fontSize: 17, fontWeight: "600", color: colors.text },
  next: { flexShrink: 1, fontSize: 17, color: colors.textMuted },
  yours: { flexShrink: 1, fontSize: 17, fontWeight: "700", color: colors.primary },
});
