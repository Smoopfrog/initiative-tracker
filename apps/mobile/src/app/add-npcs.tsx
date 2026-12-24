import { useState } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { randomUUID } from "expo-crypto";
import { router } from "expo-router";
import { combatantsFromNpc, type Character } from "@initiative/shared";
import { Button } from "@/components/Button";
import { colors, radius, spacing } from "@/constants/theme";
import { useDmEncounter, useRoster } from "@/state/AppDataProvider";
import { characterStats } from "@/utils/characterStats";
import { closeModal } from "@/utils/navigation";

const MAX_OF_ONE_KIND = 20;

/** Picks how many of each saved NPC to add to the encounter. */
export default function AddNpcsScreen() {
  const { state, dispatch } = useDmEncounter();
  const { state: roster } = useRoster();
  const [counts, setCounts] = useState<Record<string, number>>({});

  const npcs = roster.characters.filter((c) => c.kind === "npc");
  const total = npcs.reduce((sum, npc) => sum + (counts[npc.id] ?? 0), 0);

  const add = () => {
    for (const npc of npcs) {
      const ids = Array.from({ length: counts[npc.id] ?? 0 }, () => randomUUID());

      for (const combatant of combatantsFromNpc(npc, ids, state.combatants)) {
        dispatch({ type: "addCombatant", combatant });
      }
    }

    closeModal();
  };

  return (
    <View style={styles.screen}>
      <FlatList
        contentContainerStyle={styles.list}
        data={npcs}
        extraData={counts}
        keyExtractor={(npc) => npc.id}
        renderItem={({ item }) => (
          <NpcRow
            npc={item}
            count={counts[item.id] ?? 0}
            onChange={(count) => setCounts((current) => ({ ...current, [item.id]: count }))}
          />
        )}
        ListHeaderComponent={
          <Text style={styles.text}>Each one rolls its own initiative when it&apos;s added.</Text>
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.text}>No saved NPCs yet.</Text>
            <Button
              label="Save an NPC"
              onPress={() => router.push({ pathname: "/library/new", params: { kind: "npc" } })}
            />
          </View>
        }
      />
      {npcs.length > 0 ? (
        <View style={styles.footer}>
          <Button
            label={total > 0 ? `Add ${total} to encounter` : "Add to encounter"}
            disabled={total === 0}
            onPress={add}
          />
        </View>
      ) : null}
    </View>
  );
}

interface NpcRowProps {
  npc: Character;
  count: number;
  onChange: (count: number) => void;
}

function NpcRow({ npc, count, onChange }: NpcRowProps) {
  return (
    <View style={styles.row}>
      <View style={styles.details}>
        <Text style={styles.name}>{npc.name}</Text>
        <Text style={styles.text}>{characterStats(npc)}</Text>
      </View>
      <Button
        label="−"
        variant="secondary"
        accessibilityLabel={`One fewer ${npc.name}`}
        disabled={count === 0}
        onPress={() => onChange(count - 1)}
        style={styles.stepButton}
      />
      <Text style={styles.count} accessibilityLabel={`${count} ${npc.name}`} aria-live="polite">
        {count}
      </Text>
      <Button
        label="+"
        variant="secondary"
        accessibilityLabel={`One more ${npc.name}`}
        disabled={count >= MAX_OF_ONE_KIND}
        onPress={() => onChange(count + 1)}
        style={styles.stepButton}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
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
  text: { fontSize: 15, color: colors.textMuted },
  stepButton: { width: 48, paddingHorizontal: 0 },
  count: { minWidth: 28, textAlign: "center", fontSize: 18, fontWeight: "600", color: colors.text },
  empty: { alignItems: "center", gap: spacing.lg, marginTop: spacing.xl },
  footer: {
    padding: spacing.lg,
    paddingBottom: spacing.xl,
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
});
