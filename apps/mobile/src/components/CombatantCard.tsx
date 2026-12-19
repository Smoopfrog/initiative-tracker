import { Pressable, StyleSheet, Text, View } from "react-native";
import { getHpStatus, type ActiveCondition, type Combatant, type HpStatus } from "@initiative/shared";
import { colors, radius, spacing } from "@/constants/theme";

interface CombatantCardProps {
  combatant: Combatant;
  /** True when it's this combatant's turn. */
  isActive: boolean;
  onPress: () => void;
}

const hpColor: Record<HpStatus, string> = {
  healthy: colors.hpHealthy,
  bloodied: colors.hpBloodied,
  down: colors.hpDown,
};

const conditionLabel = (condition: ActiveCondition) =>
  condition.level ? `${condition.name} ${condition.level}` : condition.name;

export function CombatantCard({ combatant, isActive, onPress }: CombatantCardProps) {
  const { name, kind, initiative, ac, hp, maxHp, tempHp, conditions } = combatant;
  const status = getHpStatus(combatant);
  const hpPercent = Math.round((hp / maxHp) * 100);

  const description = [
    name,
    kind === "pc" ? "player character" : "NPC",
    `initiative ${initiative}`,
    `AC ${ac}`,
    `${hp} of ${maxHp} HP`,
    tempHp > 0 && `${tempHp} temporary HP`,
    status !== "healthy" && status,
    ...conditions.map(conditionLabel),
    isActive && "current turn",
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={description}
      accessibilityHint="Opens HP and details"
      accessibilityState={{ selected: isActive }}
      style={({ pressed }) => [
        styles.card,
        isActive && styles.active,
        status === "down" && styles.down,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.initiative}>
        <Text style={styles.initiativeValue}>{initiative}</Text>
        <Text style={styles.caption}>INIT</Text>
      </View>

      <View style={styles.body}>
        <View style={styles.nameRow}>
          <Text style={styles.name} numberOfLines={1}>
            {name}
          </Text>
          <Text style={[styles.kind, { color: kind === "pc" ? colors.pc : colors.npc }]}>
            {kind.toUpperCase()}
          </Text>
        </View>

        <View style={styles.hpTrack}>
          <View
            style={[styles.hpFill, { width: `${hpPercent}%`, backgroundColor: hpColor[status] }]}
          />
        </View>

        <View style={styles.hpRow}>
          <Text style={styles.hpText}>
            {hp} / {maxHp} HP
          </Text>
          {tempHp > 0 && <Text style={styles.tempHp}>+{tempHp} temp</Text>}
          {status !== "healthy" && (
            <Text style={[styles.status, { color: hpColor[status] }]}>
              {status === "down" ? "Down" : "Bloodied"}
            </Text>
          )}
        </View>

        {conditions.length > 0 && (
          <View style={styles.conditions}>
            {conditions.map((condition) => (
              <Text key={condition.name} style={styles.condition}>
                {conditionLabel(condition)}
              </Text>
            ))}
          </View>
        )}
      </View>

      <View style={styles.ac}>
        <Text style={styles.acValue}>{ac}</Text>
        <Text style={styles.caption}>AC</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: "transparent",
  },
  active: {
    borderColor: colors.primary,
    backgroundColor: colors.activeBackground,
  },
  down: { opacity: 0.55 },
  pressed: { opacity: 0.7 },

  initiative: { width: 44, alignItems: "center" },
  initiativeValue: { fontSize: 24, fontWeight: "700", color: colors.text },
  caption: { fontSize: 10, fontWeight: "600", color: colors.textMuted, letterSpacing: 0.5 },

  body: { flex: 1, gap: spacing.xs },
  nameRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  name: { flexShrink: 1, fontSize: 17, fontWeight: "600", color: colors.text },
  kind: { fontSize: 11, fontWeight: "700", letterSpacing: 0.5 },

  hpTrack: {
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.hpTrack,
    overflow: "hidden",
  },
  hpFill: { height: "100%", borderRadius: radius.pill },
  hpRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  hpText: { fontSize: 13, color: colors.textMuted, fontVariant: ["tabular-nums"] },
  tempHp: { fontSize: 13, fontWeight: "600", color: colors.tempHp },
  status: { fontSize: 13, fontWeight: "600" },

  conditions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  condition: {
    fontSize: 12,
    color: colors.text,
    backgroundColor: colors.background,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    overflow: "hidden",
  },

  ac: {
    width: 48,
    paddingVertical: spacing.xs,
    alignItems: "center",
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  acValue: { fontSize: 20, fontWeight: "700", color: colors.text },
});
