import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Button } from "@/components/Button";
import { ConfirmButton } from "@/components/ConfirmButton";
import { ErrorText } from "@/components/ErrorText";
import { Field } from "@/components/Field";
import { colors, spacing } from "@/constants/theme";
import { useApiData, useTask } from "@/hooks/useApiData";
import { useSwitcher } from "@/state/AppDataProvider";
import type { EncounterList } from "@/state/appRemote";
import { closeModal } from "@/utils/navigation";

/** For the DM: rename an encounter, show it to players, or delete it. */
export default function EditEncounterScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { encounterId, request, openEncounter, goLive } = useSwitcher();
  const { data, error } = useApiData<EncounterList>("/encounters");
  /** Null until it's edited, so the saved name shows as soon as it loads. */
  const [draft, setDraft] = useState<string | null>(null);
  const task = useTask();
  const encounter = data?.encounters.find((e) => e.id === id);

  if (!encounter) {
    return (
      <View style={[styles.screen, styles.content]}>
        <Text style={styles.text}>{data ? "This encounter is gone." : "Loading…"}</Text>
        <ErrorText message={error} />
      </View>
    );
  }

  const name = draft ?? encounter.name;

  const rename = (nameToSend = name) =>
    task.run(async () => {
      if (!nameToSend.trim()) {
        throw new Error("Give the encounter a name");
      }

      await request(`/encounters/${id}`, { method: "PATCH", body: { name: nameToSend } });
      closeModal();
    });

  const show = () =>
    task.run(async () => {
      await goLive(id);
      closeModal();
    });

  const remove = () =>
    task.run(async () => {
      const next = data?.encounters.find((e) => e.isLive && e.campaignId === encounter.campaignId);

      // Move off it first: the app always has an encounter open.
      if (id === encounterId && next) {
        await openEncounter(next.id);
      }

      await request(`/encounters/${id}`, { method: "DELETE" });
      router.dismissTo("/encounters");
    });

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.row}>
        <Field
          label="Name"
          value={name}
          onChangeText={setDraft}
          maxLength={100}
          returnKeyType="done"
          onSubmitEditing={(event) => rename(event.nativeEvent.text)}
        />
      </View>
      <Button label="Save name" onPress={() => rename()} disabled={task.busy || !name.trim()} />
      {encounter.isLive ? (
        <Text style={styles.text}>
          Players can see this encounter. To delete it, show them another one first.
        </Text>
      ) : (
        <>
          <Text style={styles.text}>Only you can see this encounter.</Text>
          <ConfirmButton
            label="Show to players"
            confirmLabel="Tap again to show it to players"
            onConfirm={show}
          />
          <ConfirmButton
            label="Delete encounter"
            confirmLabel="Tap again to delete it for good"
            onConfirm={remove}
          />
        </>
      )}
      <ErrorText message={task.error ?? error} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.md },
  /** Field fills the width of a row. */
  row: { flexDirection: "row" },
  text: { fontSize: 15, color: colors.textMuted },
});
