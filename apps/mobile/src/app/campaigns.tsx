import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Account } from "@/components/Account";
import { Button } from "@/components/Button";
import { ChoiceRow } from "@/components/ChoiceRow";
import { ConfirmButton } from "@/components/ConfirmButton";
import { ErrorText } from "@/components/ErrorText";
import { Field } from "@/components/Field";
import { dismissKeyboardMode } from "@/constants/keyboards";
import { colors, spacing } from "@/constants/theme";
import { useApiData, useTask } from "@/hooks/useApiData";
import { useEncounter, useSwitcher } from "@/state/AppDataProvider";
import type { CampaignList } from "@/state/appRemote";

/** The campaigns this user runs or plays in: start, join, or switch to one. */
export default function CampaignsScreen() {
  const { campaignId, request, openEncounter, leaveCampaign } = useSwitcher();
  const { data, error, reload } = useApiData<CampaignList>("/campaigns");
  const isDm = useEncounter().data.role === "dm";
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const task = useTask();

  const open = async (id: string, liveEncounterId: string | null) => {
    if (!liveEncounterId) {
      throw new Error("There's no encounter to open in that campaign yet");
    }

    // Reopening the current one would leave an encounter the DM is still preparing.
    if (id !== campaignId) {
      await openEncounter(liveEncounterId);
    }

    router.dismissTo("/");
  };

  const join = (codeToSend = code) =>
    task.run(async () => {
      const { id, liveEncounterId } = await request<CampaignList["joined"][number]>("/join", {
        method: "POST",
        body: { code: codeToSend },
      });
      await open(id, liveEncounterId);
    });

  const create = (nameToSend = name) =>
    task.run(async () => {
      if (!nameToSend.trim()) {
        throw new Error("Give the campaign a name");
      }

      const { id, liveEncounterId } = await request<CampaignList["campaigns"][number]>(
        "/campaigns",
        { method: "POST", body: { name: nameToSend } }
      );
      await open(id, liveEncounterId);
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

  const running = (
    <>
      <Text style={styles.heading} accessibilityRole="header">
        You&apos;re the DM
      </Text>
      {data?.campaigns.map(({ id, name: title, liveEncounterId }) => (
        <ChoiceRow
          key={id}
          title={title}
          selected={id === campaignId}
          disabled={task.busy}
          onPress={() => task.run(() => open(id, liveEncounterId))}
        />
      ))}
      <View style={styles.row}>
        <Field
          label="New campaign"
          placeholder="Curse of Strahd"
          value={name}
          onChangeText={setName}
          maxLength={100}
          returnKeyType="done"
          // The state can be a keystroke behind here, which would cut the name short.
          onSubmitEditing={(event) => create(event.nativeEvent.text)}
        />
      </View>
      <Button
        label="Create campaign"
        onPress={() => create()}
        disabled={task.busy || !name.trim()}
      />
    </>
  );

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={dismissKeyboardMode}
      automaticallyAdjustKeyboardInsets
    >
      <ErrorText message={task.error ?? error} />
      {/* What this user is doing now comes first. */}
      {isDm ? running : null}

      <Text style={styles.heading} accessibilityRole="header">
        You&apos;re a player
      </Text>
      <Button
        label="Your characters"
        variant="secondary"
        onPress={() => router.push("/characters")}
      />
      {data?.joined.map(({ id, name: title, dm, liveEncounterId }) => (
        <View key={id} style={styles.joined}>
          <ChoiceRow
            title={title}
            details={`DM: ${dm}`}
            selected={id === campaignId}
            disabled={task.busy}
            onPress={() => task.run(() => open(id, liveEncounterId))}
          />
          <ConfirmButton
            label="Leave"
            confirmLabel="Tap again to leave. You'd need a code to rejoin"
            onConfirm={() => leave(id)}
          />
        </View>
      ))}
      <View style={styles.row}>
        <Field
          label="Join code from your DM"
          placeholder="ABCD EFGH"
          value={code}
          onChangeText={setCode}
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          maxLength={20}
          returnKeyType="join"
          onSubmitEditing={(event) => join(event.nativeEvent.text)}
        />
      </View>
      <Button label="Join campaign" onPress={() => join()} disabled={task.busy || !code.trim()} />

      {isDm ? null : running}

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
