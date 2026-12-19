import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import type { DndCondition } from "@initiative/shared";
import { conditionIcons } from "@/constants/conditionIcons";
import { colors, radius, spacing } from "@/constants/theme";

interface ConditionRowProps {
  condition: DndCondition;
  checked: boolean;
  onToggle: () => void;
  /** Extra controls shown under the row while it's checked (the Exhaustion level). */
  children?: ReactNode;
}

/** The descriptions are written across several indented lines; show them as one paragraph. */
const oneParagraph = (text: string) => text.replace(/\s*\n\s*/g, " ").trim();

export function ConditionRow({ condition, checked, onToggle, children }: ConditionRowProps) {
  const description = oneParagraph(condition.description);

  return (
    <View style={[styles.row, checked && styles.checked]}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="checkbox"
        accessibilityLabel={condition.name}
        accessibilityHint={description}
        aria-checked={checked}
        style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}
      >
        <MaterialIcons
          name={checked ? "check-box" : "check-box-outline-blank"}
          size={26}
          color={checked ? colors.primary : colors.textMuted}
        />
        <View style={styles.text}>
          <View style={styles.title}>
            <MaterialIcons name={conditionIcons[condition.name]} size={18} color={colors.text} />
            <Text style={styles.name}>{condition.name}</Text>
          </View>
          <Text style={styles.description}>{description}</Text>
        </View>
      </Pressable>

      {checked && children ? <View style={styles.extra}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: "transparent",
  },
  checked: { borderColor: colors.primary, backgroundColor: colors.activeBackground },
  toggle: { flexDirection: "row", gap: spacing.md, padding: spacing.md },
  pressed: { opacity: 0.7 },
  text: { flex: 1, gap: spacing.xs },
  title: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  name: { fontSize: 17, fontWeight: "600", color: colors.text },
  description: { fontSize: 14, lineHeight: 20, color: colors.textMuted },
  extra: { paddingHorizontal: spacing.md, paddingBottom: spacing.md },
});
