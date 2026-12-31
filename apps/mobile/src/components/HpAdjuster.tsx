import { useState, type Dispatch } from "react";
import { Keyboard, StyleSheet, Text, TextInput, View } from "react-native";
import {
  getHpStatus,
  parseWholeNumber,
  type Combatant,
  type EncounterAction,
} from "@initiative/shared";
import { Button } from "@/components/Button";
import { colors, radius, spacing } from "@/constants/theme";

interface HpAdjusterProps {
  combatant: Combatant;
  dispatch: Dispatch<EncounterAction>;
  /** Puts the cursor in the amount box as soon as this shows. */
  autoFocus?: boolean;
  /** Called after a change is made. */
  onApplied?: () => void;
}

type HpAction = "applyDamage" | "heal" | "grantTempHp";

/** Type an amount, then tap Damage, Heal or Temp HP. Changes apply right away. */
export function HpAdjuster({
  combatant,
  dispatch,
  autoFocus = false,
  onApplied,
}: HpAdjusterProps) {
  const [amountText, setAmountText] = useState("");
  const amount = parseWholeNumber(amountText);
  const canApply = amount !== null && amount > 0;
  const status = getHpStatus(combatant);

  const apply = (type: HpAction) => {
    if (!canApply) {
      return;
    }

    dispatch({ type, id: combatant.id, amount });
    setAmountText("");
    // The iPhone number pad has no key to close it.
    Keyboard.dismiss();
    onApplied?.();
  };

  return (
    <View style={styles.card}>
      <View style={styles.summary} accessible accessibilityRole="summary">
        <Text style={styles.hp}>
          {combatant.hp}
          <Text style={styles.maxHp}> / {combatant.maxHp} HP</Text>
        </Text>
        <View style={styles.badges}>
          {combatant.tempHp > 0 && <Text style={styles.tempHp}>+{combatant.tempHp} temp</Text>}
          {status !== "healthy" && (
            <Text style={[styles.status, status === "down" ? styles.down : styles.bloodied]}>
              {status === "down" ? "Down" : "Bloodied"}
            </Text>
          )}
        </View>
      </View>

      <TextInput
        value={amountText}
        autoFocus={autoFocus}
        onChangeText={setAmountText}
        placeholder="Amount"
        placeholderTextColor={colors.textMuted}
        accessibilityLabel="Amount of damage or healing"
        keyboardType="number-pad"
        style={styles.input}
      />

      <View style={styles.buttons}>
        <Button
          label="Damage"
          variant="danger"
          disabled={!canApply}
          onPress={() => apply("applyDamage")}
          style={styles.button}
        />
        <Button
          label="Heal"
          disabled={!canApply}
          onPress={() => apply("heal")}
          style={styles.button}
        />
        <Button
          label="Temp HP"
          variant="secondary"
          disabled={!canApply}
          onPress={() => apply("grantTempHp")}
          style={styles.button}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
  },
  summary: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" },
  hp: { fontSize: 34, fontWeight: "700", color: colors.text, fontVariant: ["tabular-nums"] },
  maxHp: { fontSize: 17, fontWeight: "500", color: colors.textMuted },
  badges: { flexDirection: "row", gap: spacing.sm },
  tempHp: { fontSize: 15, fontWeight: "600", color: colors.tempHp },
  status: { fontSize: 15, fontWeight: "600" },
  bloodied: { color: colors.hpBloodied },
  down: { color: colors.hpDown },
  input: {
    minHeight: 48,
    paddingHorizontal: spacing.md,
    fontSize: 20,
    textAlign: "center",
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
  },
  buttons: { flexDirection: "row", gap: spacing.sm },
  button: { flex: 1, paddingHorizontal: spacing.sm },
});
