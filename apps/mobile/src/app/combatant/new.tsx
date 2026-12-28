import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { randomUUID } from "expo-crypto";
import { router } from "expo-router";
import { combatantsFromNpc, emptyCombatantForm, type NewCombatant } from "@initiative/shared";
import { Button } from "@/components/Button";
import { CombatantForm, useCombatantForm } from "@/components/CombatantForm";
import { CreaturePicker, type CreatureCounts } from "@/components/CreaturePicker";
import { MonsterPicker, monsterToCreature } from "@/components/MonsterPicker";
import { SegmentedControl } from "@/components/SegmentedControl";
import { dismissKeyboardMode } from "@/constants/keyboards";
import { colors, spacing } from "@/constants/theme";
import { useMonsters } from "@/hooks/useMonsters";
import { useDmEncounter, useRoster } from "@/state/AppDataProvider";
import { closeModal } from "@/utils/navigation";

const sourceOptions = [
  { value: "monsters", label: "Monsters" },
  { value: "saved", label: "Saved NPCs" },
  { value: "new", label: "New" },
] as const;

type Source = (typeof sourceOptions)[number]["value"];

/** Adds to the encounter: monsters from the rulebook, copies of saved NPCs, or someone new. */
export default function AddToEncounterScreen() {
  const { state, dispatch } = useDmEncounter();
  const { state: roster } = useRoster();
  const { monsters, error, reload } = useMonsters();
  const npcs = roster.characters.filter((c) => c.kind === "npc");
  const [source, setSource] = useState<Source>(npcs.length > 0 ? "saved" : "monsters");
  // Everything is kept here so switching tabs doesn't lose anything. Both lists
  // share one set of counts, so a single tap adds what was picked in either.
  const [search, setSearch] = useState("");
  const [counts, setCounts] = useState<CreatureCounts>({});
  const form = useCombatantForm(emptyCombatantForm());

  const picked = [...npcs, ...(monsters ?? []).map(monsterToCreature)].filter(
    (creature) => (counts[creature.id] ?? 0) > 0
  );
  const total = picked.reduce((sum, creature) => sum + counts[creature.id], 0);

  const addPicked = () => {
    const added: NewCombatant[] = [];

    for (const creature of picked) {
      const ids = Array.from({ length: counts[creature.id] }, () => randomUUID());
      // Counts the ones just added too, so a saved Ogre and a rulebook Ogre get different names.
      added.push(...combatantsFromNpc(creature, ids, [...state.combatants, ...added]));
    }

    for (const combatant of added) {
      dispatch({ type: "addCombatant", combatant });
    }

    closeModal();
  };

  const addNew = () => {
    const values = form.submit();

    if (!values) {
      return;
    }

    dispatch({ type: "addCombatant", combatant: { id: randomUUID(), ...values } });
    closeModal();
  };

  return (
    <View style={styles.screen}>
      <View style={styles.source}>
        <SegmentedControl
          label="Add from"
          options={sourceOptions}
          value={source}
          onChange={setSource}
        />
      </View>

      {source === "monsters" ? (
        <MonsterPicker
          monsters={monsters}
          error={error}
          onRetry={reload}
          search={search}
          onSearch={setSearch}
          counts={counts}
          onChange={setCounts}
        />
      ) : null}

      {source === "saved" ? (
        <CreaturePicker
          creatures={npcs}
          counts={counts}
          onChange={setCounts}
          empty={
            <View style={styles.empty}>
              <Text style={styles.text}>No saved NPCs yet.</Text>
              <Button
                label="Save an NPC"
                onPress={() => router.push({ pathname: "/library/new", params: { kind: "npc" } })}
              />
            </View>
          }
        />
      ) : null}

      {source === "new" ? (
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={dismissKeyboardMode}
          automaticallyAdjustKeyboardInsets
        >
          <CombatantForm form={form} autoFocusName />
          <Button label="Add to encounter" onPress={addNew} />
        </ScrollView>
      ) : (
        <View style={styles.footer}>
          <Text style={styles.text}>
            {total > 0
              ? picked.map((creature) => `${counts[creature.id]} × ${creature.name}`).join(", ")
              : "Each one rolls its own initiative when it's added."}
          </Text>
          <Button
            label={total > 0 ? `Add ${total} to encounter` : "Add to encounter"}
            disabled={total === 0}
            onPress={addPicked}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  source: { padding: spacing.lg, paddingBottom: 0 },
  content: { padding: spacing.lg, gap: spacing.xl },
  empty: { alignItems: "center", gap: spacing.lg, marginTop: spacing.xl },
  text: { fontSize: 15, color: colors.textMuted },
  footer: {
    gap: spacing.md,
    padding: spacing.lg,
    paddingBottom: spacing.xl,
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
});
