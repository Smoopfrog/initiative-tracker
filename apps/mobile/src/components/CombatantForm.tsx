import { useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import {
  parseCombatantForm,
  type CombatantFormErrors,
  type CombatantFormValues,
  type CombatantKind,
  type ParsedCombatantForm,
} from "@initiative/shared";
import { Field } from "@/components/Field";
import { SegmentedControl } from "@/components/SegmentedControl";
import { spacing } from "@/constants/theme";

/** Holds the form's text and errors. `submit` returns the parsed values, or null if invalid. */
export function useCombatantForm(initial: CombatantFormValues) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<CombatantFormErrors>({});

  const setField = <K extends keyof CombatantFormValues>(
    field: K,
    value: CombatantFormValues[K]
  ) => {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const submit = (): ParsedCombatantForm | null => {
    const result = parseCombatantForm(values);

    if (!result.ok) {
      setErrors(result.errors);
      return null;
    }

    return result.values;
  };

  return { values, errors, setField, submit };
}

const kindOptions = [
  { value: "pc", label: "Player character" },
  { value: "npc", label: "NPC / monster" },
] as const satisfies readonly { value: CombatantKind; label: string }[];

// iOS's number pad has no minus key, so signed fields get the punctuation keyboard.
const signedKeyboard = Platform.OS === "ios" ? "numbers-and-punctuation" : "numeric";

interface CombatantFormProps {
  form: ReturnType<typeof useCombatantForm>;
  autoFocusName?: boolean;
}

export function CombatantForm({ form, autoFocusName = false }: CombatantFormProps) {
  const { values, errors, setField } = form;

  return (
    <View style={styles.form}>
      <Field
        label="Name"
        value={values.name}
        onChangeText={(text) => setField("name", text)}
        error={errors.name}
        autoFocus={autoFocusName}
        autoCapitalize="words"
        autoCorrect={false}
        returnKeyType="next"
      />

      <SegmentedControl
        label="Type"
        options={kindOptions}
        value={values.kind}
        onChange={(kind) => setField("kind", kind)}
      />

      <View style={styles.row}>
        <Field
          label="Initiative"
          value={values.initiative}
          onChangeText={(text) => setField("initiative", text)}
          error={errors.initiative}
          keyboardType={signedKeyboard}
          placeholder="0"
        />
        <Field
          label="Initiative bonus"
          value={values.initiativeBonus}
          onChangeText={(text) => setField("initiativeBonus", text)}
          error={errors.initiativeBonus}
          keyboardType={signedKeyboard}
          placeholder="0"
        />
      </View>

      <View style={styles.row}>
        <Field
          label="AC"
          value={values.ac}
          onChangeText={(text) => setField("ac", text)}
          error={errors.ac}
          keyboardType="number-pad"
        />
        <Field
          label="Max HP"
          value={values.maxHp}
          onChangeText={(text) => setField("maxHp", text)}
          error={errors.maxHp}
          keyboardType="number-pad"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.lg },
  row: { flexDirection: "row", gap: spacing.md, alignItems: "flex-start" },
});
