import { useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { router, Stack } from "expo-router";
import type { Character, CombatantKind } from "@initiative/shared";
import { Account } from "@/components/Account";
import { Button } from "@/components/Button";
import { SegmentedControl } from "@/components/SegmentedControl";
import { SyncBanner } from "@/components/SyncBanner";
import { characterKindOptions } from "@/constants/characterKinds";
import { colors, radius, spacing } from "@/constants/theme";
import { useFreshRoster, useRoster } from "@/state/AppDataProvider";
import { characterStats, spokenCharacterStats } from "@/utils/characterStats";

const text = {
  pc: {
    intro: "Your players' characters in this campaign. Add them to a fight from the Encounter screen.",
    empty: "No characters yet.",
    add: "Add character",
  },
  npc: {
    intro: "Monsters and other NPCs, for all your campaigns. Save each one once, then add as many as you need to a fight.",
    empty: "No NPCs yet.",
    add: "Add NPC",
  },
} as const satisfies Record<CombatantKind, object>;

/** The open campaign's party and all the DM's NPCs, ready to add to an encounter. */
export default function LibraryScreen() {
  useFreshRoster();
  const { state } = useRoster();
  const [kind, setKind] = useState<CombatantKind>("pc");
  const addNew = () => router.push({ pathname: "/library/new", params: { kind } });

  return (
    <View style={styles.screen}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Button label="Add" variant="text" accessibilityLabel={text[kind].add} onPress={addNew} />
          ),
        }}
      />
      <SyncBanner />
      <FlatList
        contentContainerStyle={styles.list}
        data={state.characters.filter((c) => c.kind === kind)}
        keyExtractor={(character) => character.id}
        renderItem={({ item }) => <CharacterRow character={item} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <SegmentedControl
              label="Show"
              options={characterKindOptions}
              value={kind}
              onChange={setKind}
            />
            <Text style={styles.intro}>{text[kind].intro}</Text>
          </View>
        }
        ListFooterComponent={
          <View style={styles.footer}>
            <Button
              label="Campaigns"
              variant="secondary"
              onPress={() => router.push("/campaigns")}
            />
            <Account />
          </View>
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyText}>{text[kind].empty}</Text>
            <Button label={text[kind].add} onPress={addNew} />
          </View>
        }
      />
    </View>
  );
}

function CharacterRow({ character }: { character: Character }) {
  return (
    <Pressable
      onPress={() => router.push({ pathname: "/library/[id]", params: { id: character.id } })}
      accessibilityRole="button"
      accessibilityLabel={spokenCharacterStats(character)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Text style={styles.name}>{character.name}</Text>
      <Text style={styles.details}>{characterStats(character)}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  list: { padding: spacing.lg, gap: spacing.md },
  header: { gap: spacing.md },
  intro: { fontSize: 15, color: colors.textMuted },
  row: {
    gap: spacing.xs,
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
  },
  pressed: { opacity: 0.7 },
  name: { fontSize: 18, fontWeight: "600", color: colors.text },
  details: { fontSize: 15, color: colors.textMuted },
  empty: { alignItems: "center", gap: spacing.lg, marginTop: spacing.xl },
  footer: { marginTop: spacing.xl },
  emptyText: { color: colors.textMuted, fontSize: 16 },
});
