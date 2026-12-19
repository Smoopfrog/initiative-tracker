import { StyleSheet, Text, View } from "react-native";
import { MAX_EXHAUSTION_LEVEL } from "@initiative/shared";
import { Button } from "@/components/Button";
import { colors, spacing } from "@/constants/theme";

interface ExhaustionLevelProps {
  level: number;
  /** One line per level, e.g. "1: Disadvantage on ability checks". */
  levelEffects: readonly string[];
  onChange: (level: number) => void;
}

/** − / + for the Exhaustion level, with every effect that applies at that level. */
export function ExhaustionLevel({ level, levelEffects, onChange }: ExhaustionLevelProps) {
  return (
    <View style={styles.container}>
      <View style={styles.stepper}>
        <Button
          label="−"
          variant="secondary"
          accessibilityLabel="Lower exhaustion level"
          disabled={level <= 1}
          onPress={() => onChange(level - 1)}
          style={styles.button}
        />
        <Text style={styles.level} accessibilityRole="text" aria-live="polite">
          Level {level}
        </Text>
        <Button
          label="+"
          variant="secondary"
          accessibilityLabel="Raise exhaustion level"
          disabled={level >= MAX_EXHAUSTION_LEVEL}
          onPress={() => onChange(level + 1)}
          style={styles.button}
        />
      </View>

      {/* Effects stack: a creature suffers its level and every level below it. */}
      <View style={styles.effects}>
        {levelEffects.slice(0, level).map((effect) => (
          <Text key={effect} style={styles.effect}>
            {effect}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.md, paddingLeft: 26 + spacing.md },
  stepper: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  button: { width: 48, paddingHorizontal: 0 },
  level: { minWidth: 72, textAlign: "center", fontSize: 17, fontWeight: "600", color: colors.text },
  effects: { gap: spacing.xs },
  effect: { fontSize: 14, color: colors.text },
});
