import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { randomUUID } from "expo-crypto";
import { combatantsFromNpc, emptyCombatantForm } from "@initiative/shared";
import { Button } from "@/components/Button";
import { CombatantForm, useCombatantForm } from "@/components/CombatantForm";
import { SavedNpcPicker, type NpcCounts } from "@/components/SavedNpcPicker";
import { SegmentedControl } from "@/components/SegmentedControl";
import { colors, spacing } from "@/constants/theme";
import { useDmEncounter, useRoster } from "@/state/AppDataProvider";
import { closeModal } from "@/utils/navigation";

const sourceOptions = [
  { value: "saved", label: "Saved NPCs" },
  { value: "new", label: "New" },
] as const;

type Source = (typeof sourceOptions)[number]["value"];

/** Adds to the encounter: copies of saved NPCs, or someone new. */
export default function AddToEncounterScreen() {
  const { state, dispatch } = useDmEncounter();
  const { state: roster } = useRoster();
  const npcs = roster.characters.filter((c) => c.kind === "npc");
  const [source, setSource] = useState<Source>(npcs.length > 0 ? "saved" : "new");
  // Both are kept here so switching tabs doesn't lose anything.
  const [counts, setCounts] = useState<NpcCounts>({});
  const form = useCombatantForm(emptyCombatantForm());

  const addSaved = () => {
    for (const npc of npcs) {
      const ids = Array.from({ length: counts[npc.id] ?? 0 }, () => randomUUID());

      for (const combatant of combatantsFromNpc(npc, ids, state.combatants)) {
        dispatch({ type: "addCombatant", combatant });
      }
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

      {source === "saved" ? (
        <SavedNpcPicker npcs={npcs} counts={counts} onChange={setCounts} onAdd={addSaved} />
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          automaticallyAdjustKeyboardInsets
        >
          <CombatantForm form={form} autoFocusName />
          <Button label="Add to encounter" onPress={addNew} />
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  source: { padding: spacing.lg, paddingBottom: 0 },
  content: { padding: spacing.lg, gap: spacing.xl },
});
