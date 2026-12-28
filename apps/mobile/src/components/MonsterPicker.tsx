import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import {
  formatChallengeRating,
  searchMonsters,
  SRD_ATTRIBUTION,
  type Monster,
} from "@initiative/shared";
import { Button } from "@/components/Button";
import { CreaturePicker, type Creature, type CreatureCounts } from "@/components/CreaturePicker";
import { ErrorText } from "@/components/ErrorText";
import { Field } from "@/components/Field";
import { colors, spacing } from "@/constants/theme";

export const monsterToCreature = (monster: Monster): Creature => ({
  id: monster.key,
  name: monster.name,
  ac: monster.ac,
  maxHp: monster.maxHp,
  initiativeBonus: monster.initiativeBonus,
  // \u00a0 is a space that never breaks across lines.
  note: `CR\u00a0${formatChallengeRating(monster.challengeRating)}`,
});

interface MonsterPickerProps {
  /** Null until they've loaded. */
  monsters: readonly Monster[] | null;
  error: string | null;
  onRetry: () => void;
  search: string;
  onSearch: (search: string) => void;
  counts: CreatureCounts;
  onChange: (counts: CreatureCounts) => void;
}

/** Searches the rulebook's monsters and picks how many of each to add. */
export function MonsterPicker({
  monsters,
  error,
  onRetry,
  search,
  onSearch,
  counts,
  onChange,
}: MonsterPickerProps) {
  if (!monsters) {
    return (
      <View style={styles.waiting}>
        {error ? (
          <>
            <ErrorText message={error} />
            <Button label="Try again" onPress={onRetry} />
          </>
        ) : (
          <ActivityIndicator accessibilityLabel="Loading monsters" />
        )}
      </View>
    );
  }

  return (
    <>
      <View style={styles.search}>
        <Field
          label="Search monsters"
          value={search}
          onChangeText={onSearch}
          placeholder="Owlbear"
          autoCorrect={false}
          autoCapitalize="none"
          clearButtonMode="while-editing"
          returnKeyType="search"
        />
      </View>
      <CreaturePicker
        creatures={searchMonsters(monsters, search).map(monsterToCreature)}
        counts={counts}
        onChange={onChange}
        empty={
          <Text style={styles.text}>
            No monsters found. Only the free 2024 rules are here, so some from the Monster Manual
            are missing. You can add those under New.
          </Text>
        }
        footer={<Text style={styles.credit}>{SRD_ATTRIBUTION}</Text>}
      />
    </>
  );
}

const styles = StyleSheet.create({
  waiting: { flex: 1, alignItems: "center", gap: spacing.lg, padding: spacing.xl },
  // A row, so the field stretches across instead of down.
  search: { flexDirection: "row", paddingHorizontal: spacing.lg, paddingTop: spacing.lg },
  text: { fontSize: 15, color: colors.textMuted },
  credit: { fontSize: 12, color: colors.textMuted },
});
