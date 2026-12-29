import { Platform, Pressable, StyleSheet, Text } from "react-native";
import { Stack } from "expo-router";
import { colors, radius, spacing } from "@/constants/theme";

interface SaveButtonProps {
  onPress: () => void;
}

/**
 * Puts a green Save button at the top right of the screen it's used in. On iOS
 * it's a native button, so it has the same shape and glass finish as the other
 * header buttons. Other platforms use `headerRight`.
 */
export function HeaderSaveButton({ onPress }: SaveButtonProps) {
  return (
    <Stack.Screen
      options={{
        headerRight: () => <SaveButton onPress={onPress} />,
        unstable_headerRightItems: () => [
          {
            type: "button",
            label: "Save",
            labelStyle: { fontSize: 16, fontWeight: "600", color: colors.primaryText },
            variant: "prominent",
            tintColor: colors.save,
            accessibilityLabel: "Save changes",
            onPress,
          },
        ],
      }}
    />
  );
}

function SaveButton({ onPress }: SaveButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      // Makes up for being shorter than other buttons, to fit in the header.
      hitSlop={spacing.sm}
      accessibilityRole="button"
      accessibilityLabel="Save changes"
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <Text style={styles.label}>Save</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    height: 40,
    justifyContent: "center",
    // Phones leave space beside header buttons; browsers don't.
    marginRight: Platform.OS === "web" ? spacing.lg : 0,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.save,
  },
  pressed: { opacity: 0.7 },
  label: { fontSize: 16, fontWeight: "600", color: colors.primaryText },
});
