import { FlatList, StyleSheet, Text, View } from "react-native";
import { CombatantCard } from "@/components/CombatantCard";
import { TurnControls } from "@/components/TurnControls";
import { colors, spacing } from "@/constants/theme";
import { useEncounter } from "@/state/EncounterProvider";

export default function EncounterScreen() {
  const { state } = useEncounter();

  return (
    <View style={styles.screen}>
      <FlatList
        data={state.combatants}
        keyExtractor={(combatant) => combatant.id}
        renderItem={({ item }) => (
          <CombatantCard combatant={item} isActive={item.id === state.activeCombatantId} />
        )}
        contentContainerStyle={styles.list}
        ListEmptyComponent={<Text style={styles.empty}>No combatants yet.</Text>}
      />
      <TurnControls />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  list: { padding: spacing.lg, gap: spacing.md },
  empty: { textAlign: "center", color: colors.textMuted, marginTop: spacing.xl },
});
