import { FlatList, StyleSheet, Text, View } from "react-native";
import { randomUUID } from "expo-crypto";
import { router } from "expo-router";
import { isPlayedBy, type EncounterState, type PlayerEncounterState } from "@initiative/shared";
import { Button } from "@/components/Button";
import { ClearButtons } from "@/components/ClearButtons";
import { CombatantCard } from "@/components/CombatantCard";
import { EncounterStatus } from "@/components/EncounterStatus";
import { EncounterTools } from "@/components/EncounterTools";
import { PlayerTurnBar } from "@/components/PlayerTurnBar";
import { SyncBanner } from "@/components/SyncBanner";
import { TurnControls } from "@/components/TurnControls";
import { colors, spacing } from "@/constants/theme";
import { useFollowTurn } from "@/hooks/useFollowTurn";
import { createDemo } from "@/state/demoEncounter";
import { useDmEncounter, useEncounter, useRoster } from "@/state/AppDataProvider";

const openCombatant = (id: string) =>
  router.push({ pathname: "/combatant/[id]", params: { id } });

export default function EncounterScreen() {
  const { data } = useEncounter();

  return (
    <View style={styles.screen}>
      <SyncBanner />
      {data.role === "dm" ? (
        <DmEncounter state={data.encounter} />
      ) : (
        <PlayerEncounter state={data.encounter} characterId={data.characterId} />
      )}
    </View>
  );
}

function DmEncounter({ state }: { state: EncounterState }) {
  const { dispatch } = useDmEncounter();
  const { state: library, dispatch: dispatchToLibrary } = useRoster();
  const followTurn = useFollowTurn(state);

  const loadDemo = () => {
    const demo = createDemo(library.characters, randomUUID);
    demo.roster.forEach(dispatchToLibrary);
    demo.encounter.forEach(dispatch);
  };

  return (
    <>
      <FlatList
        {...followTurn}
        data={state.combatants}
        keyExtractor={(combatant) => combatant.id}
        renderItem={({ item }) => (
          <CombatantCard
            combatant={item}
            isActive={item.id === state.activeCombatantId}
            onPress={() => openCombatant(item.id)}
          />
        )}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={styles.header}>
            <EncounterStatus />
            <EncounterTools />
          </View>
        }
        ListFooterComponent={
          <View style={styles.footer}>
            <Button
              label="Invite players"
              variant="secondary"
              onPress={() => router.push("/campaign")}
            />
            <ClearButtons />
          </View>
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.text}>No combatants yet.</Text>
            <Button label="Add combatant" onPress={() => router.push("/combatant/new")} />
            <Button
              label="Load demo encounter"
              variant="secondary"
              onPress={loadDemo}
            />
          </View>
        }
      />
      <TurnControls />
    </>
  );
}

interface PlayerEncounterProps {
  state: PlayerEncounterState;
  characterId: string | null;
}

/** What a player gets: the fight to follow, and only their own character to tap. */
function PlayerEncounter({ state, characterId }: PlayerEncounterProps) {
  const followTurn = useFollowTurn(state);
  const isInFight = state.combatants.some((c) => isPlayedBy(c, characterId));

  return (
    <>
      <FlatList
        {...followTurn}
        data={state.combatants}
        keyExtractor={(combatant) => combatant.id}
        renderItem={({ item }) => {
          const isMine = isPlayedBy(item, characterId);

          return (
            <CombatantCard
              combatant={item}
              isActive={item.id === state.activeCombatantId}
              isMine={isMine}
              onPress={isMine ? () => openCombatant(item.id) : undefined}
            />
          );
        }}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          characterId === null ? (
            <Button label="Pick your character" onPress={() => router.push("/character")} />
          ) : !isInFight && state.combatants.length > 0 ? (
            <Text style={styles.text}>Your DM hasn&apos;t added your character to this fight yet.</Text>
          ) : undefined
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.text}>Your DM hasn&apos;t added anyone yet.</Text>
          </View>
        }
      />
      <PlayerTurnBar state={state} characterId={characterId} />
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  list: { padding: spacing.lg, gap: spacing.md },
  header: { gap: spacing.md },
  footer: { marginTop: spacing.lg },
  empty: { alignItems: "center", gap: spacing.lg, marginTop: spacing.xl },
  text: { color: colors.textMuted, fontSize: 16 },
});
