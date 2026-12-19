import { useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import {
  parseCharacterForm,
  type CharacterDetails,
  type CharacterFormErrors,
  type CharacterFormValues,
} from "@initiative/shared";
import { Field } from "@/components/Field";
import { spacing } from "@/constants/theme";

/** Holds the form's text and errors. `submit` returns the parsed values, or null if invalid. */
export function useCharacterForm(initial: CharacterFormValues) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<CharacterFormErrors>({});

  const setField = (field: keyof CharacterFormValues, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const submit = (): CharacterDetails | null => {
    const result = parseCharacterForm(values);

    if (!result.ok) {
      setErrors(result.errors);
      return null;
    }

    return result.values;
  };

  return { values, errors, setField, submit };
}

// iOS's number pad has no minus key, so the signed bonus gets the punctuation keyboard.
const signedKeyboard = Platform.OS === "ios" ? "numbers-and-punctuation" : "numeric";

interface CharacterFormProps {
  form: ReturnType<typeof useCharacterForm>;
  autoFocusName?: boolean;
}

export function CharacterForm({ form, autoFocusName = false }: CharacterFormProps) {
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
      />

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
        <Field
          label="Init bonus"
          value={values.initiativeBonus}
          onChangeText={(text) => setField("initiativeBonus", text)}
          error={errors.initiativeBonus}
          keyboardType={signedKeyboard}
          placeholder="0"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.lg },
  row: { flexDirection: "row", gap: spacing.md, alignItems: "flex-start" },
});
