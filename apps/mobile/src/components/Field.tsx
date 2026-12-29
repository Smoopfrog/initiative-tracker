import type { ComponentRef, Ref } from "react";
import { StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native";
import { colors, radius, spacing } from "@/constants/theme";

interface FieldProps extends Omit<TextInputProps, "style"> {
  label: string;
  /** The text box itself, for moving the cursor to it. */
  ref?: Ref<ComponentRef<typeof TextInput>>;
  error?: string;
  /** For a box that empties itself when submitted, so leaving it doesn't bring the text back. */
  clearsOnSubmit?: boolean;
}

/** A labeled text input with an error message underneath. */
export function Field({
  label,
  error,
  clearsOnSubmit = false,
  value,
  onChangeText,
  ...inputProps
}: FieldProps) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={error}
        placeholderTextColor={colors.textMuted}
        value={value}
        onChangeText={onChangeText}
        // On iOS, fast typing can leave the state behind what's on screen, so
        // take the text once more when leaving the box.
        onEndEditing={({ nativeEvent: { text } }) => {
          if (!clearsOnSubmit && text !== value) {
            onChangeText?.(text);
          }
        }}
        {...inputProps}
        style={[styles.input, error ? styles.inputError : null]}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { flex: 1, gap: spacing.xs },
  label: { fontSize: 13, fontWeight: "600", color: colors.textMuted },
  input: {
    minHeight: 48,
    paddingHorizontal: spacing.md,
    fontSize: 17,
    color: colors.text,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
  },
  inputError: { borderColor: colors.hpDown },
  error: { fontSize: 13, color: colors.hpDown },
});
