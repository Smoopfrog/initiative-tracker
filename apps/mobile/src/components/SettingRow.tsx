import { Platform, StyleSheet, Switch, Text, View } from "react-native";
import { colors, radius, spacing } from "@/constants/theme";

interface SettingRowProps {
  title: string;
  /** What the current choice means. */
  details: string;
  value: boolean;
  onChange: (value: boolean) => void;
}

/** The web version has its own green knob, and no track when it's off, unless told otherwise. */
const switchColors =
  Platform.OS === "web"
    ? {
        trackColor: { true: colors.primary, false: colors.textMuted },
        // Only the web has this prop, so React Native's types don't know it.
        activeThumbColor: colors.surface,
      }
    : { trackColor: { true: colors.primary } };

/** One setting that's on or off. */
export function SettingRow({ title, details, value, onChange }: SettingRowProps) {
  return (
    <View style={styles.row}>
      <View style={styles.text}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.details}>{details}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        accessibilityLabel={title}
        accessibilityHint={details}
        {...switchColors}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
  },
  text: { flex: 1, gap: spacing.xs },
  title: { fontSize: 17, fontWeight: "600", color: colors.text },
  details: { fontSize: 15, color: colors.textMuted },
});
