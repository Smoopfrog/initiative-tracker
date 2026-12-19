import { StyleSheet, Text, View } from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { isCustomCondition, type ActiveCondition } from "@initiative/shared";
import { conditionIcon } from "@/constants/conditionIcons";
import { colors, radius, spacing } from "@/constants/theme";

/** Plain-text label, also read by screen readers: "Exhaustion 2", "Blessed (from Lyra)". */
export const conditionLabel = (condition: ActiveCondition) => {
  if (isCustomCondition(condition)) {
    return condition.note ? `${condition.name} (${condition.note})` : condition.name;
  }

  return condition.level ? `${condition.name} ${condition.level}` : condition.name;
};

/** A small pill with the condition's icon and name, plus a custom condition's note. */
export function ConditionBadge({ condition }: { condition: ActiveCondition }) {
  const custom = isCustomCondition(condition);
  const note = custom ? condition.note : undefined;

  return (
    <View style={styles.badge} accessibilityLabel={conditionLabel(condition)}>
      <MaterialIcons name={conditionIcon(condition)} size={14} color={colors.text} />
      <Text style={styles.text} numberOfLines={1}>
        {custom ? condition.name : conditionLabel(condition)}
        {note ? <Text style={styles.note}> · {note}</Text> : null}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    maxWidth: "100%",
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    backgroundColor: colors.background,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: radius.pill,
  },
  text: { flexShrink: 1, fontSize: 12, color: colors.text },
  note: { color: colors.textMuted },
});
