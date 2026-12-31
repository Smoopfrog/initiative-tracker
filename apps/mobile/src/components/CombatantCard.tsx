import { Pressable, StyleSheet, Text, View } from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { getHpStatus, type HpStatus, type VisibleCombatant } from "@initiative/shared";
import { ConditionBadge, conditionLabel } from "@/components/ConditionBadge";
import { colors, radius, spacing } from "@/constants/theme";

interface CombatantCardProps {
  combatant: VisibleCombatant;
  /** True when it's this combatant's turn. */
  isActive: boolean;
  /** True for the character this player plays. */
  isMine?: boolean;
  /** Left out when this user can't change this combatant. */
  onPress?: () => void;
  /** Tapping the HP. Left out when this user can't change it. */
  onPressHp?: () => void;
}

const statusLabel: Record<HpStatus, string> = {
  healthy: "Healthy",
  bloodied: "Bloodied",
  down: "Down",
};

const hpColor: Record<HpStatus, string> = {
  healthy: colors.hpHealthy,
  bloodied: colors.hpBloodied,
  down: colors.hpDown,
};

export function CombatantCard({
  combatant,
  isActive,
  isMine = false,
  onPress,
  onPressHp,
}: CombatantCardProps) {
  const { name, kind, initiative, conditions } = combatant;
  // Players don't get a monster's numbers, and maybe not each other's.
  const numbers = combatant.hidden ? null : combatant;
  const status = combatant.hidden ? combatant.hpStatus : getHpStatus(combatant);

  const { ac } = combatant;
  const hpPercent = combatant.hidden
    ? combatant.hpPercent
    : Math.round((combatant.hp / combatant.maxHp) * 100);

  const description = [
    name,
    isMine && "your character",
    kind === "pc" ? "player character" : "NPC",
    `initiative ${initiative}`,
    ac !== undefined && `AC ${ac}`,
    numbers && `${numbers.hp} of ${numbers.maxHp} HP`,
    numbers && numbers.tempHp > 0 && `${numbers.tempHp} temporary HP`,
    combatant.hidden && hpPercent !== undefined && `about ${hpPercent}% health`,
    (!numbers || status !== "healthy") && status,
    ...conditions.map(conditionLabel),
    isActive && "current turn",
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : "summary"}
      accessibilityLabel={description}
      accessibilityHint={onPress ? "Opens HP and details" : undefined}
      // Screen readers treat the card as one button, so the HP inside it is offered as an action.
      accessibilityActions={onPressHp && [{ name: "changeHp", label: "Change HP" }]}
      onAccessibilityAction={({ nativeEvent }) => {
        if (nativeEvent.actionName === "changeHp") {
          onPressHp?.();
        }
      }}
      aria-selected={isActive}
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
          {isMine ? <Text style={styles.mine}>YOU</Text> : null}
        </View>

        {/* A shortcut for touch only: a button can't hold another button on the web. */}
        <Pressable
          onPress={onPressHp}
          disabled={!onPressHp}
          hitSlop={hpHitSlop}
          tabIndex={-1}
          style={({ pressed }) => [styles.hp, pressed && styles.pressed]}
        >
          {hpPercent !== undefined ? (
            <View style={styles.hpTrack}>
              <View
                style={[
                  styles.hpFill,
                  {
                    width: `${hpPercent}%`,
                    backgroundColor: hpColor[status],
                  },
                ]}
              />
            </View>
          ) : null}

          <View style={styles.hpRow}>
            {numbers ? (
              <Text style={styles.hpText}>
                {numbers.hp} / {numbers.maxHp} HP
              </Text>
            ) : null}
            {numbers && numbers.tempHp > 0 ? (
              <Text style={styles.tempHp}>+{numbers.tempHp} temp</Text>
            ) : null}
            {!numbers || status !== "healthy" ? (
              <Text style={[styles.status, { color: hpColor[status] }]}>{statusLabel[status]}</Text>
            ) : null}
            {onPressHp ? (
              <MaterialIcons name="edit" size={14} color={colors.textMuted} style={styles.hpIcon} />
            ) : null}
          </View>
        </Pressable>

        {conditions.length > 0 && (
          <View style={styles.conditions}>
            {conditions.map((condition) => (
              <ConditionBadge key={condition.name} condition={condition} />
            ))}
          </View>
        )}
      </View>

      {ac !== undefined ? (
        <View style={styles.ac}>
          <Text style={styles.acValue}>{ac}</Text>
          <Text style={styles.caption}>AC</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/** Makes the HP easier to hit without making the card taller. */
const hpHitSlop = { top: spacing.sm, bottom: spacing.sm };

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
  mine: { fontSize: 11, fontWeight: "700", letterSpacing: 0.5, color: colors.primary },

  hp: { gap: spacing.xs },
  hpIcon: { marginLeft: "auto" },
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
