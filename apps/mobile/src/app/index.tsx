import { useState } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { randomUUID } from "expo-crypto";
import { router, Stack } from "expo-router";
import { isPlayedBy, type EncounterState, type PlayerEncounterState } from "@initiative/shared";
import { Button } from "@/components/Button";
import { CombatantCard } from "@/components/CombatantCard";
import { ErrorText } from "@/components/ErrorText";
import { HeaderMenu } from "@/components/HeaderMenu";
import { PlayerSetup } from "@/components/PlayerSetup";
import { PlayerTurnBar } from "@/components/PlayerTurnBar";
import { QuickHp } from "@/components/QuickHp";
import { SyncBanner } from "@/components/SyncBanner";
import { TurnControls } from "@/components/TurnControls";
import { colors, spacing } from "@/constants/theme";
import { useAddParty } from "@/hooks/useAddParty";
import { useEncounterMenu } from "@/hooks/useEncounterMenu";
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
        <PlayerEncounter
          state={data.encounter}
          characterId={data.characterId}
          canAdd={data.canEditStats}
        />
      )}
    </View>
  );
}

function DmEncounter({ state }: { state: EncounterState }) {
  const { dispatch, isLive } = useDmEncounter();
  const menu = useEncounterMenu();
  const addParty = useAddParty();
  const { state: library, dispatch: dispatchToLibrary } = useRoster();
  const followTurn = useFollowTurn(state);
  const [hpId, setHpId] = useState<string | null>(null);

  const loadDemo = () => {
    const demo = createDemo(library.characters, randomUUID);
    demo.roster.forEach(dispatchToLibrary);
    demo.encounter.forEach(dispatch);
  };

  return (
    <>
      <HeaderMenu sections={menu.sections} />
      <FlatList
        {...followTurn}
        data={state.combatants}
        keyExtractor={(combatant) => combatant.id}
        renderItem={({ item }) => (
          <CombatantCard
            combatant={item}
            isActive={item.id === state.activeCombatantId}
            onPress={() => openCombatant(item.id)}
            onPressHp={() => setHpId(item.id)}
          />
        )}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View>
            <Text style={styles.status}>
              {isLive ? "Players can see this encounter" : "Only you can see this encounter"}
            </Text>
            <ErrorText message={menu.error} />
          </View>
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.text}>No combatants yet.</Text>
            {addParty ? <Button {...addParty} /> : null}
            <Button
              label="Add combatant"
              variant={addParty ? "secondary" : "primary"}
              onPress={() => router.push("/combatant/new")}
            />
            <Button
              label="Load demo encounter"
              variant="secondary"
              onPress={loadDemo}
            />
          </View>
        }
      />
      <TurnControls />
      {hpId ? <QuickHp combatantId={hpId} onClose={() => setHpId(null)} /> : null}
    </>
  );
}

interface PlayerEncounterProps {
  state: PlayerEncounterState;
  characterId: string | null;
  /** Whether the DM lets players add characters themselves. */
  canAdd: boolean;
}

/** What a player gets: the fight to follow, and only their own character to tap. */
function PlayerEncounter({ state, characterId, canAdd }: PlayerEncounterProps) {
  const followTurn = useFollowTurn(state);
  const [hpId, setHpId] = useState<string | null>(null);
  const isInFight = state.combatants.some((c) => isPlayedBy(c, characterId));

  return (
    <>
      <Stack.Screen
        options={{
          // Clears the DM's menu, for someone going from their own campaign to one they play in.
          unstable_headerRightItems: undefined,
          headerLeft: () => (
            <Button label="Campaigns" variant="text" onPress={() => router.push("/campaigns")} />
          ),
          headerRight: () => (
            <Button
              label="Character"
              variant="text"
              accessibilityLabel="Pick your character"
              onPress={() => router.push("/character")}
            />
          ),
        }}
      />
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
              onPressHp={isMine ? () => setHpId(item.id) : undefined}
            />
          );
        }}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          isInFight ? undefined : (
            <PlayerSetup hasCharacter={characterId !== null} canAdd={canAdd} />
          )
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.text}>Nobody is in this fight yet.</Text>
          </View>
        }
      />
      <PlayerTurnBar state={state} characterId={characterId} />
      {hpId ? <QuickHp combatantId={hpId} onClose={() => setHpId(null)} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  list: { padding: spacing.lg, gap: spacing.md },
  status: { fontSize: 15, color: colors.textMuted },
  empty: { alignItems: "center", gap: spacing.lg, marginTop: spacing.xl },
  text: { color: colors.textMuted, fontSize: 16 },
});
