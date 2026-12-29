import { useRef, useState, type ComponentRef } from "react";
import { ScrollView, StyleSheet, Text, View, type TextInput } from "react-native";
import {
  describeInitiativeRoll,
  initiativeEntryOrder,
  parseInitiatives,
  rollInitiative,
  type Combatant,
  type InitiativeRoll,
} from "@initiative/shared";
import { Button } from "@/components/Button";
import { Field } from "@/components/Field";
import { dismissKeyboardMode, signedKeyboard } from "@/constants/keyboards";
import { colors, spacing } from "@/constants/theme";
import { useDmEncounter } from "@/state/AppDataProvider";
import { closeModal } from "@/utils/navigation";

const formatBonus = (bonus: number) => (bonus < 0 ? `−${Math.abs(bonus)}` : `+${bonus}`);

/** Everyone's initiative on one screen, for the start of a fight. */
export default function InitiativeScreen() {
  const { state, dispatch } = useDmEncounter();
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [rolls, setRolls] = useState<Record<string, InitiativeRoll | undefined>>({});
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const inputs = useRef(new Map<string, ComponentRef<typeof TextInput>>());

  const combatants = initiativeEntryOrder(state.combatants);
  const isEmpty = ({ id }: Combatant) => (texts[id] ?? "").trim() === "";
  const npcsToRoll = combatants.filter((c) => c.kind === "npc" && isEmpty(c));

  const setText = (id: string, text: string) => {
    setTexts((current) => ({ ...current, [id]: text }));
    setRolls((current) => ({ ...current, [id]: undefined }));
    setErrors((current) => ({ ...current, [id]: undefined }));
  };

  const rollFor = (targets: Combatant[]) => {
    for (const { id, initiativeBonus } of targets) {
      const result = rollInitiative(initiativeBonus);
      setText(id, String(result.total));
      setRolls((current) => ({ ...current, [id]: result }));
    }
  };

  const save = () => {
    const result = parseInitiatives(state.combatants, texts);

    if (!result.ok) {
      setErrors(result.errors);
      // The problem may be scrolled out of sight above the Save button, so go to it.
      const first = combatants.find(({ id }) => result.errors[id]);
      inputs.current.get(first?.id ?? "")?.focus();
      return;
    }

    if (Object.keys(result.initiatives).length > 0) {
      dispatch({ type: "setInitiatives", initiatives: result.initiatives });
    }

    closeModal();
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={dismissKeyboardMode}
      automaticallyAdjustKeyboardInsets
    >
      <Text style={styles.text}>
        Type each total, including the bonus. Leave a box empty to keep the number it has now.
      </Text>

      <Button
        label="Roll for NPCs"
        variant="secondary"
        accessibilityLabel="Roll for every NPC with an empty box"
        disabled={npcsToRoll.length === 0}
        onPress={() => rollFor(npcsToRoll)}
      />

      {combatants.map((combatant, index) => {
        const { id, name } = combatant;
        const next = combatants[index + 1];
        const roll = rolls[id];

        return (
          <View key={id} style={styles.combatant}>
            <View style={styles.row}>
              <Field
                ref={(input) => {
                  if (input) {
                    inputs.current.set(id, input);
                  } else {
                    inputs.current.delete(id);
                  }
                }}
                label={`${name} (${formatBonus(combatant.initiativeBonus)})`}
                value={texts[id] ?? ""}
                onChangeText={(text) => setText(id, text)}
                error={errors[id]}
                keyboardType={signedKeyboard}
                placeholder={`Now ${combatant.initiative}`}
                returnKeyType={next ? "next" : "done"}
                // "submit" keeps the keyboard up while moving to the next box.
                submitBehavior={next ? "submit" : "blurAndSubmit"}
                onSubmitEditing={() => next && inputs.current.get(next.id)?.focus()}
              />
              <Button
                label="Roll"
                variant="secondary"
                accessibilityLabel={`Roll initiative for ${name}`}
                onPress={() => rollFor([combatant])}
              />
            </View>
            {roll ? (
              <Text style={styles.text} aria-live="polite">
                Rolled {describeInitiativeRoll(roll)}
              </Text>
            ) : null}
          </View>
        );
      })}

      <Button label="Save initiative" disabled={combatants.every(isEmpty)} onPress={save} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: spacing.xl, gap: spacing.lg },
  combatant: { gap: spacing.xs },
  row: { flexDirection: "row", alignItems: "flex-end", gap: spacing.sm },
  text: { fontSize: 15, color: colors.textMuted },
});
