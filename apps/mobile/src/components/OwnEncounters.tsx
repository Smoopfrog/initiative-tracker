import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Button } from "@/components/Button";
import { ChoiceRow } from "@/components/ChoiceRow";
import { ErrorText } from "@/components/ErrorText";
import { Field } from "@/components/Field";
import { colors, spacing } from "@/constants/theme";
import { useTask } from "@/hooks/useApiData";
import { useEncounter, useSwitcher } from "@/state/AppDataProvider";
import type { OwnEncounter } from "@/state/appRemote";

interface OwnEncountersProps {
  encounters: OwnEncounter[];
  /** Opens an encounter and goes to it. */
  onOpen: (id: string) => Promise<void>;
}

/** The encounters this user runs as the DM, and a way to start another. */
export function OwnEncounters({ encounters, onOpen }: OwnEncountersProps) {
  const { encounterId, campaignId, request } = useSwitcher();
  const isDm = useEncounter().data.role === "dm";
  const [name, setName] = useState("");
  const task = useTask();

  const create = (nameToSend = name) =>
    task.run(async () => {
      if (!nameToSend.trim()) {
        throw new Error("Give the encounter a name");
      }

      const { id } = await request<{ id: string }>("/encounters", {
        method: "POST",
        // While playing in someone else's campaign, it goes in the user's own first one.
        body: { name: nameToSend, ...(isDm ? { campaignId } : {}) },
      });
      await onOpen(id);
    });

  return (
    <>
      <Text style={styles.heading} accessibilityRole="header">
        You&apos;re the DM
      </Text>
      {encounters.map((encounter) => (
        <View key={encounter.id} style={styles.row}>
          <View style={styles.choice}>
            <ChoiceRow
              title={encounter.name}
              details={describe(encounter)}
              selected={encounter.id === encounterId}
              disabled={task.busy}
              onPress={() => task.run(() => onOpen(encounter.id))}
            />
          </View>
          <Button
            label="Edit"
            variant="text"
            accessibilityLabel={`Edit ${encounter.name}`}
            onPress={() =>
              router.push({ pathname: "/edit-encounter", params: { id: encounter.id } })
            }
          />
        </View>
      ))}
      <View style={styles.row}>
        <Field
          label="New encounter"
          placeholder="Goblin ambush"
          value={name}
          onChangeText={setName}
          maxLength={100}
          returnKeyType="done"
          // The state can be a keystroke behind here, which would cut the name short.
          onSubmitEditing={(event) => create(event.nativeEvent.text)}
        />
      </View>
      <Button
        label="Create encounter"
        onPress={() => create()}
        disabled={task.busy || !name.trim()}
      />
      <Text style={styles.text}>Players can&apos;t see a new encounter until you show it to them.</Text>
      <ErrorText message={task.error} />
    </>
  );
}

function describe({ combatantCount, isLive }: OwnEncounter) {
  const count = `${combatantCount} combatant${combatantCount === 1 ? "" : "s"}`;
  return isLive ? `${count} · Players can see it` : count;
}

const styles = StyleSheet.create({
  heading: { fontSize: 20, fontWeight: "700", color: colors.text, marginTop: spacing.sm },
  row: { flexDirection: "row", alignItems: "center" },
  choice: { flex: 1 },
  text: { fontSize: 15, color: colors.textMuted },
});
