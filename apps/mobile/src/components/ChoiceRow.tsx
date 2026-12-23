import { Pressable, StyleSheet, Text, View } from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { colors, radius, spacing } from "@/constants/theme";

interface ChoiceRowProps {
  title: string;
  details?: string;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
}

/** One option in a list where only one can be chosen. */
export function ChoiceRow({ title, details, selected, disabled = false, onPress }: ChoiceRowProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityLabel={details ? `${title}, ${details}` : title}
      aria-checked={selected}
      aria-disabled={disabled}
      style={({ pressed }) => [
        styles.row,
        selected && styles.selected,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <View style={styles.text}>
        <Text style={styles.title}>{title}</Text>
        {details ? <Text style={styles.details}>{details}</Text> : null}
      </View>
      {selected ? <MaterialIcons name="check" size={24} color={colors.primary} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    minHeight: 48,
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: "transparent",
  },
  selected: { borderColor: colors.primary },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.5 },
  text: { flex: 1, gap: spacing.xs },
  title: { fontSize: 18, fontWeight: "600", color: colors.text },
  details: { fontSize: 15, color: colors.textMuted },
});
