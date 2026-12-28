import { useState, type Dispatch } from "react";
import { StyleSheet, Text, View } from "react-native";
import {
  describeInitiativeRoll,
  parseWholeNumber,
  rollInitiative,
  type Combatant,
  type EncounterAction,
  type InitiativeRoll,
} from "@initiative/shared";
import { Button } from "@/components/Button";
import { Field } from "@/components/Field";
import { signedKeyboard } from "@/constants/keyboards";
import { colors, spacing } from "@/constants/theme";
import { closeModal } from "@/utils/navigation";

interface InitiativeSetterProps {
  combatant: Combatant;
  dispatch: Dispatch<EncounterAction>;
}

/** For a player: type what they rolled at the table, or roll in the app, then set it. */
export function InitiativeSetter({ combatant, dispatch }: InitiativeSetterProps) {
  const [text, setText] = useState("");
  const [lastRoll, setLastRoll] = useState<InitiativeRoll | null>(null);
  const initiative = parseWholeNumber(text);

  const roll = () => {
    const result = rollInitiative(combatant.initiativeBonus);
    setText(String(result.total));
    setLastRoll(result);
  };

  const save = () => {
    if (initiative === null) {
      return;
    }

    dispatch({ type: "setInitiatives", initiatives: { [combatant.id]: initiative } });
    // Back to the turn order, to see where they ended up.
    closeModal();
  };

  return (
    <View style={styles.section}>
      <Text style={styles.heading} accessibilityRole="header">
        Initiative
      </Text>
      <View style={styles.row}>
        <Field
          label="Total, including your bonus"
          value={text}
          onChangeText={(typed) => {
            setText(typed);
            setLastRoll(null);
          }}
          error={text.trim() !== "" && initiative === null ? "Enter a whole number" : undefined}
          keyboardType={signedKeyboard}
          placeholder={`Now ${combatant.initiative}`}
        />
      </View>
      {lastRoll ? (
        <Text style={styles.text} aria-live="polite">
          Rolled {describeInitiativeRoll(lastRoll)}
        </Text>
      ) : null}
      <View style={styles.row}>
        <Button
          label="Roll for me"
          variant="secondary"
          accessibilityLabel="Roll initiative: d20 plus bonus"
          onPress={roll}
          style={styles.button}
        />
        <Button
          label="Set initiative"
          disabled={initiative === null}
          onPress={save}
          style={styles.button}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.lg },
  heading: { fontSize: 20, fontWeight: "700", color: colors.text },
  row: { flexDirection: "row", gap: spacing.sm },
  button: { flex: 1, paddingHorizontal: spacing.sm },
  text: { fontSize: 15, color: colors.textMuted },
});
