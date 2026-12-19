import { StyleSheet, Text, View } from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { isCustomCondition, type ActiveCondition } from "@initiative/shared";
import { conditionIcon } from "@/constants/conditionIcons";
import { colors, radius, spacing } from "@/constants/theme";

export const conditionLabel = (condition: ActiveCondition) =>
  !isCustomCondition(condition) && condition.level
    ? `${condition.name} ${condition.level}`
    : condition.name;

/** A small pill with the condition's icon and name. */
export function ConditionBadge({ condition }: { condition: ActiveCondition }) {
  return (
    <View style={styles.badge}>
      <MaterialIcons name={conditionIcon(condition)} size={14} color={colors.text} />
      <Text style={styles.text}>{conditionLabel(condition)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    backgroundColor: colors.background,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: radius.pill,
  },
  text: { fontSize: 12, color: colors.text },
});
