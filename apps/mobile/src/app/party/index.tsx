import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import type { Character } from "@initiative/shared";
import { useAuth } from "@/auth/AuthProvider";
import { Button } from "@/components/Button";
import { ConfirmButton } from "@/components/ConfirmButton";
import { SyncBanner } from "@/components/SyncBanner";
import { colors, radius, spacing } from "@/constants/theme";
import { useRoster, useSyncStatus } from "@/state/AppDataProvider";

const signed = (n: number) => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);

/** The saved party: player characters that can be added to any encounter. */
export default function PartyScreen() {
  const { state } = useRoster();
  const { offline } = useSyncStatus();
  const { session, signOut } = useAuth();

  return (
    <View style={styles.screen}>
      <SyncBanner />
      <FlatList
        contentContainerStyle={styles.list}
        data={state.characters}
        keyExtractor={(character) => character.id}
        renderItem={({ item }) => <CharacterRow character={item} />}
        ListHeaderComponent={
          <Text style={styles.intro}>
            Your party, saved between fights. Add them to an encounter from the Encounter screen.
          </Text>
        }
        ListFooterComponent={
          <View style={styles.account}>
            <Text style={styles.intro}>Signed in as {session?.user.username}</Text>
            <ConfirmButton
              label="Sign out"
              confirmLabel={
                offline ? "Unsaved changes will be lost. Tap again" : "Tap again to sign out"
              }
              onConfirm={signOut}
            />
          </View>
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyText}>No characters yet.</Text>
            <Button label="Add character" onPress={() => router.push("/party/new")} />
          </View>
        }
      />
    </View>
  );
}

function CharacterRow({ character }: { character: Character }) {
  const details = `AC ${character.ac} · ${character.maxHp} HP · ${signed(character.initiativeBonus)} init`;

  return (
    <Pressable
      onPress={() => router.push({ pathname: "/party/[id]", params: { id: character.id } })}
      accessibilityRole="button"
      accessibilityLabel={`${character.name}, AC ${character.ac}, ${character.maxHp} HP, initiative bonus ${character.initiativeBonus}`}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Text style={styles.name}>{character.name}</Text>
      <Text style={styles.details}>{details}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  list: { padding: spacing.lg, gap: spacing.md },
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
  account: { gap: spacing.sm, marginTop: spacing.xl },
  emptyText: { color: colors.textMuted, fontSize: 16 },
});
