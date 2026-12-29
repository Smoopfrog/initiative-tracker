import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { ConfirmButton } from "@/components/ConfirmButton";
import { ErrorText } from "@/components/ErrorText";
import { Field } from "@/components/Field";
import { HeaderSaveButton } from "@/components/SaveButton";
import { colors, spacing } from "@/constants/theme";
import { useApiData, useTask } from "@/hooks/useApiData";
import { useSwitcher } from "@/state/AppDataProvider";
import type { CampaignList } from "@/state/appRemote";
import { closeModal } from "@/utils/navigation";

/** For the DM: rename the open campaign, or delete it. */
export default function EditCampaignScreen() {
  const { campaignId, request, deleteCampaign } = useSwitcher();
  const { data, error } = useApiData<CampaignList>("/campaigns");
  /** Null until it's edited, so the saved name shows as soon as it loads. */
  const [draft, setDraft] = useState<string | null>(null);
  const task = useTask();
  const campaign = data?.campaigns.find((c) => c.id === campaignId);

  if (!campaign) {
    return (
      <View style={[styles.screen, styles.content]}>
        <Text style={styles.text}>{data ? "This campaign is gone." : "Loading…"}</Text>
        <ErrorText message={error} />
      </View>
    );
  }

  const name = draft ?? campaign.name;

  const rename = (nameToSend = name) =>
    task.run(async () => {
      if (!nameToSend.trim()) {
        throw new Error("Give the campaign a name");
      }

      await request(`/campaigns/${campaignId}`, { method: "PATCH", body: { name: nameToSend } });
      closeModal();
    });

  const remove = () =>
    task.run(async () => {
      await deleteCampaign(campaignId);
      router.dismissTo("/");
    });

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <HeaderSaveButton onPress={() => rename()} />

      <View style={styles.row}>
        <Field
          label="Campaign name"
          value={name}
          onChangeText={setDraft}
          maxLength={100}
          returnKeyType="done"
          onSubmitEditing={(event) => rename(event.nativeEvent.text)}
        />
      </View>
      <ConfirmButton
        label="Delete campaign"
        confirmLabel="Tap again to delete its encounters and party"
        onConfirm={remove}
      />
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
