import type { ReactElement } from "react";
import { FlatList, Keyboard, StyleSheet, Text, View } from "react-native";
import type { CharacterDetails } from "@initiative/shared";
import { Button } from "@/components/Button";
import { dismissKeyboardMode } from "@/constants/keyboards";
import { colors, radius, spacing } from "@/constants/theme";
import { characterStats } from "@/utils/characterStats";

const MAX_OF_ONE_KIND = 20;

/** Something that can be added to a fight several times: a saved NPC or a monster. */
export interface Creature extends CharacterDetails {
  id: string;
  /** Shown after the name, such as "CR 2". */
  note?: string;
}

/** How many of each creature to add, by id. Missing means none. */
export type CreatureCounts = Readonly<Record<string, number>>;

interface CreaturePickerProps {
  creatures: readonly Creature[];
  counts: CreatureCounts;
  onChange: (counts: CreatureCounts) => void;
  header?: ReactElement;
  footer?: ReactElement;
  empty: ReactElement;
}

/** A list of creatures with buttons to pick how many of each. */
export function CreaturePicker({
  creatures,
  counts,
  onChange,
  header,
  footer,
  empty,
}: CreaturePickerProps) {
  return (
    <FlatList
      style={styles.picker}
      contentContainerStyle={styles.list}
      data={creatures}
      extraData={counts}
      keyExtractor={(creature) => creature.id}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={dismissKeyboardMode}
      renderItem={({ item }) => (
        <CreatureRow
          creature={item}
          count={counts[item.id] ?? 0}
          onChange={(count) => {
            // The keyboard from searching would cover the Add button.
            Keyboard.dismiss();
            onChange({ ...counts, [item.id]: count });
          }}
        />
      )}
      ListHeaderComponent={header}
      ListFooterComponent={footer}
      ListEmptyComponent={empty}
    />
  );
}

interface CreatureRowProps {
  creature: Creature;
  count: number;
  onChange: (count: number) => void;
}

function CreatureRow({ creature, count, onChange }: CreatureRowProps) {
  return (
    <View style={styles.row}>
      <View style={styles.details}>
        <Text style={styles.name}>
          {creature.name}
          {creature.note ? <Text style={styles.note}>{`  ${creature.note}`}</Text> : null}
        </Text>
        <Text style={styles.text}>{characterStats(creature)}</Text>
      </View>
      <Button
        label="−"
        variant="secondary"
        accessibilityLabel={`One fewer ${creature.name}`}
        disabled={count === 0}
        onPress={() => onChange(count - 1)}
        style={styles.stepButton}
      />
      <Text style={styles.count} accessibilityLabel={`${count} ${creature.name}`} aria-live="polite">
        {count}
      </Text>
      <Button
        label="+"
        variant="secondary"
        accessibilityLabel={`One more ${creature.name}`}
        disabled={count >= MAX_OF_ONE_KIND}
        onPress={() => onChange(count + 1)}
        style={styles.stepButton}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  picker: { flex: 1 },
  list: { padding: spacing.lg, gap: spacing.md },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
  },
  details: { flex: 1, gap: spacing.xs },
  name: { fontSize: 18, fontWeight: "600", color: colors.text },
  note: { fontSize: 13, fontWeight: "600", color: colors.textMuted },
  text: { fontSize: 15, color: colors.textMuted },
  stepButton: { width: 48, paddingHorizontal: 0 },
  count: { minWidth: 28, textAlign: "center", fontSize: 18, fontWeight: "600", color: colors.text },
});
