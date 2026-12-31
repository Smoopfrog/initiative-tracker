import { Pressable, StyleSheet, Text } from "react-native";
import type { CharacterDetails } from "@initiative/shared";
import { colors, radius, spacing } from "@/constants/theme";
import { characterStats, spokenCharacterStats } from "@/utils/characterStats";

interface CharacterRowProps {
  character: CharacterDetails;
  /** Who plays them, or where. */
  note?: string;
  onPress: () => void;
}

/** A saved character in a list, which opens their page. */
export function CharacterRow({ character, note, onPress }: CharacterRowProps) {
  const spoken = spokenCharacterStats(character);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={note ? `${spoken}, ${note}` : spoken}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Text style={styles.name}>{character.name}</Text>
      <Text style={styles.details}>{characterStats(character)}</Text>
      {note ? <Text style={styles.details}>{note}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    gap: spacing.xs,
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
  },
  pressed: { opacity: 0.7 },
  name: { fontSize: 18, fontWeight: "600", color: colors.text },
  details: { fontSize: 15, color: colors.textMuted },
});
