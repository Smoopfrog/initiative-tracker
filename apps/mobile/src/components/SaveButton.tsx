import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { Platform, Pressable, StyleSheet, Text } from "react-native";
import { Stack } from "expo-router";
import { colors, radius, spacing } from "@/constants/theme";

/**
 * Puts a green Save button at the top right of the screen it's used in. iOS 26
 * draws a glass background behind header buttons, which shows as a ring around
 * this one, and only header items can turn it off. Other platforms use `headerRight`.
 */
export function HeaderSaveButton({ onPress }: { onPress: () => void }) {
  const button = <SaveButton onPress={onPress} />;

  return (
    <Stack.Screen
      options={{
        headerRight: () => button,
        unstable_headerRightItems: () => [
          { type: "custom", element: button, hidesSharedBackground: true },
        ],
      }}
    />
  );
}

function SaveButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      // Makes up for being shorter than other buttons, to fit in the header.
      hitSlop={spacing.sm}
      accessibilityRole="button"
      accessibilityLabel="Save changes"
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <MaterialIcons name="check" size={20} color={colors.primaryText} />
      <Text style={styles.label}>Save</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    height: 36,
    // Phones leave space beside header buttons; browsers don't.
    marginRight: Platform.OS === "web" ? spacing.lg : 0,
    paddingLeft: spacing.md,
    paddingRight: spacing.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.save,
  },
  pressed: { opacity: 0.7 },
  label: { fontSize: 16, fontWeight: "600", color: colors.primaryText },
});
