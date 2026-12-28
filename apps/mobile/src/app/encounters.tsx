import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Account } from "@/components/Account";
import { Button } from "@/components/Button";
import { ChoiceRow } from "@/components/ChoiceRow";
import { ConfirmButton } from "@/components/ConfirmButton";
import { ErrorText } from "@/components/ErrorText";
import { Field } from "@/components/Field";
import { colors, spacing } from "@/constants/theme";
import { useApiData, useTask } from "@/hooks/useApiData";
import { useSwitcher } from "@/state/AppDataProvider";

interface EncounterList {
  encounters: { id: string; name: string; combatantCount: number }[];
  joined: { id: string; campaignId: string; name: string; dm: string }[];
}

/** Join an encounter with a code, or switch between the ones this user is in. */
export default function EncountersScreen() {
  const { encounterId, campaignId, request, openEncounter, leaveCampaign } = useSwitcher();
  const { data, error, reload } = useApiData<EncounterList>("/encounters");
  const [code, setCode] = useState("");
  const task = useTask();

  const open = async (id: string) => {
    if (id !== encounterId) {
      await openEncounter(id);
    }

    router.dismissTo("/");
  };

  const join = (codeToSend = code) =>
    task.run(async () => {
      const { liveEncounterId } = await request<{ liveEncounterId: string | null }>("/join", {
        method: "POST",
        body: { code: codeToSend },
      });

      if (!liveEncounterId) {
        throw new Error("You've joined, but your DM has no encounter running yet");
      }

      await open(liveEncounterId);
    });

  const leave = (id: string) =>
    task.run(async () => {
      await leaveCampaign(id);

      if (id === campaignId) {
        router.dismissTo("/");
      } else {
        await reload();
      }
    });

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      automaticallyAdjustKeyboardInsets
    >
      <Text style={styles.heading} accessibilityRole="header">
        Join a DM&apos;s encounter
      </Text>
      <View style={styles.row}>
        <Field
          label="Join code"
          placeholder="ABCD EFGH"
          value={code}
          onChangeText={setCode}
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          maxLength={20}
          returnKeyType="join"
          // The state can be a keystroke behind here, which would cut the code short.
          onSubmitEditing={(event) => join(event.nativeEvent.text)}
        />
      </View>
      <Button label="Join" onPress={() => join()} disabled={task.busy || !code.trim()} />
      <ErrorText message={task.error ?? error} />

      {data && data.joined.length > 0 ? (
        <Text style={styles.heading} accessibilityRole="header">
          Playing in
        </Text>
      ) : null}
      {data?.joined.map(({ id, campaignId: joinedId, dm }) => (
        <View key={id} style={styles.joined}>
          <ChoiceRow
            title={`${dm}'s encounter`}
            selected={id === encounterId}
            disabled={task.busy}
            onPress={() => task.run(() => open(id))}
          />
          <ConfirmButton
            label="Leave"
            confirmLabel="Tap again to leave. You'd need a code to rejoin"
            onConfirm={() => leave(joinedId)}
          />
        </View>
      ))}

      {data && data.encounters.length > 0 ? (
        <Text style={styles.heading} accessibilityRole="header">
          You&apos;re the DM
        </Text>
      ) : null}
      {data?.encounters.map(({ id, name, combatantCount }) => (
        <ChoiceRow
          key={id}
          title={name}
          details={`${combatantCount} combatant${combatantCount === 1 ? "" : "s"}`}
          selected={id === encounterId}
          disabled={task.busy}
          onPress={() => task.run(() => open(id))}
        />
      ))}

      <Account />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.md },
  heading: { fontSize: 20, fontWeight: "700", color: colors.text, marginTop: spacing.sm },
  /** Field fills the width of a row. */
  row: { flexDirection: "row" },
  joined: { gap: spacing.sm },
});
