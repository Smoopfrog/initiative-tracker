import { FlatList, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { rollNpcInitiatives } from "@initiative/shared";
import { Button } from "@/components/Button";
import { CombatantCard } from "@/components/CombatantCard";
import { TurnControls } from "@/components/TurnControls";
import { colors, spacing } from "@/constants/theme";
import { demoEncounterActions } from "@/state/demoEncounter";
import { useEncounter } from "@/state/EncounterProvider";

export default function EncounterScreen() {
  const { state, dispatch } = useEncounter();
  // Rolling everyone mid-fight would reshuffle the order, so this is only offered before combat.
  const canRollNpcs = state.round === 0 && state.combatants.some((c) => c.kind === "npc");

  return (
    <View style={styles.screen}>
      <FlatList
        data={state.combatants}
        keyExtractor={(combatant) => combatant.id}
        renderItem={({ item }) => (
          <CombatantCard
            combatant={item}
            isActive={item.id === state.activeCombatantId}
            onPress={() =>
              router.push({ pathname: "/combatant/[id]", params: { id: item.id } })
            }
          />
        )}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          canRollNpcs ? (
            <Button
              label="Roll NPC initiative"
              variant="secondary"
              accessibilityLabel="Roll initiative for all NPCs"
              onPress={() =>
                dispatch({
                  type: "setInitiatives",
                  initiatives: rollNpcInitiatives(state.combatants),
                })
              }
            />
          ) : undefined
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyText}>No combatants yet.</Text>
            <Button label="Add combatant" onPress={() => router.push("/combatant/new")} />
            <Button
              label="Load demo encounter"
              variant="secondary"
              onPress={() => demoEncounterActions.forEach(dispatch)}
            />
          </View>
        }
      />
      <TurnControls />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  list: { padding: spacing.lg, gap: spacing.md },
  empty: { alignItems: "center", gap: spacing.lg, marginTop: spacing.xl },
  emptyText: { color: colors.textMuted, fontSize: 16 },
});
