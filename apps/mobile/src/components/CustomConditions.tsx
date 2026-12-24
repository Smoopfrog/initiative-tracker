import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import {
  MAX_CUSTOM_NAME_LENGTH,
  MAX_CUSTOM_NOTE_LENGTH,
  customConditionSuggestions,
  isCustomCondition,
  type Combatant,
  type CustomCondition,
  type EncounterAction,
} from "@initiative/shared";
import { Button } from "@/components/Button";
import { Field } from "@/components/Field";
import { CUSTOM_CONDITION_ICON } from "@/constants/conditionIcons";
import { colors, radius, spacing } from "@/constants/theme";

interface CustomConditionsProps {
  combatant: Combatant;
  /** Everyone in the encounter, for suggestions. */
  combatants: readonly Pick<Combatant, "conditions">[];
  dispatch: (action: EncounterAction) => void;
}

/** Add, reuse and remove custom conditions like Blessed or Hunter's Mark. */
export function CustomConditions({ combatant, combatants, dispatch }: CustomConditionsProps) {
  const [name, setName] = useState("");
  const [note, setNote] = useState("");

  const active = combatant.conditions.filter(isCustomCondition);
  const suggestions = customConditionSuggestions(combatants, combatant);

  const add = (condition: CustomCondition) =>
    dispatch({ type: "addCondition", id: combatant.id, condition });

  const submit = (noteToAdd = note) => {
    if (!name.trim()) {
      return;
    }

    add({ custom: true, name, note: noteToAdd });
    setName("");
    setNote("");
  };

  return (
    <View style={styles.section}>
      <Text style={styles.heading} accessibilityRole="header">
        Custom
      </Text>

      {active.map((condition) => (
        <View key={condition.name} style={styles.active}>
          <MaterialIcons name={CUSTOM_CONDITION_ICON} size={18} color={colors.primary} />
          <View style={styles.activeText}>
            <Text style={styles.activeName}>{condition.name}</Text>
            {condition.note ? <Text style={styles.activeNote}>{condition.note}</Text> : null}
          </View>
          <Pressable
            onPress={() =>
              dispatch({ type: "removeCondition", id: combatant.id, name: condition.name })
            }
            accessibilityRole="button"
            accessibilityLabel={`Remove ${condition.name}`}
            hitSlop={8}
            style={({ pressed }) => [styles.remove, pressed && styles.pressed]}
          >
            <MaterialIcons name="close" size={22} color={colors.textMuted} />
          </Pressable>
        </View>
      ))}

      {suggestions.length > 0 ? (
        <View style={styles.suggestions}>
          <Text style={styles.label}>Used in this encounter</Text>
          <View style={styles.chips}>
            {suggestions.map((suggestion) => (
              <Pressable
                key={suggestion.name}
                onPress={() => add(suggestion)}
                accessibilityRole="button"
                accessibilityLabel={`Add ${suggestion.name}${suggestion.note ? `, ${suggestion.note}` : ""}`}
                style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
              >
                <MaterialIcons name="add" size={16} color={colors.primary} />
                <Text style={styles.chipText} numberOfLines={1}>
                  {suggestion.name}
                  {suggestion.note ? (
                    <Text style={styles.chipNote}> · {suggestion.note}</Text>
                  ) : null}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      <View style={styles.form}>
        <Field
          label="Name"
          placeholder="Blessed, Hunter's Mark…"
          value={name}
          onChangeText={setName}
          maxLength={MAX_CUSTOM_NAME_LENGTH}
          autoCapitalize="words"
          returnKeyType="next"
        />
        <Field
          label="Note (optional)"
          placeholder="from Lyra, +1d4 to attacks…"
          value={note}
          onChangeText={setNote}
          maxLength={MAX_CUSTOM_NOTE_LENGTH}
          returnKeyType="done"
          clearsOnSubmit
          // The state can be a keystroke behind here, which would cut the note short.
          onSubmitEditing={(event) => submit(event.nativeEvent.text)}
        />
        <Button
          label="Add custom condition"
          variant="secondary"
          disabled={!name.trim()}
          onPress={() => submit()}
        />
      </View>

      <Text style={styles.hint}>Adding a name it already has updates the note.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
  },
  heading: { fontSize: 17, fontWeight: "600", color: colors.text },
  active: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.activeBackground,
    borderWidth: 2,
    borderColor: colors.primary,
    borderRadius: radius.md,
  },
  activeText: { flex: 1, gap: 2 },
  activeName: { fontSize: 16, fontWeight: "600", color: colors.text },
  activeNote: { fontSize: 14, color: colors.textMuted },
  remove: { padding: spacing.xs },
  pressed: { opacity: 0.6 },
  suggestions: { gap: spacing.xs },
  label: { fontSize: 13, fontWeight: "600", color: colors.textMuted },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    maxWidth: "100%",
    minHeight: 36,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.pill,
  },
  chipText: { flexShrink: 1, fontSize: 14, color: colors.primary },
  chipNote: { color: colors.textMuted },
  form: { gap: spacing.md },
  hint: { fontSize: 13, color: colors.textMuted },
});
