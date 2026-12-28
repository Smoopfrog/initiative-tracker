import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Button } from "@/components/Button";
import { ConfirmButton } from "@/components/ConfirmButton";
import { ErrorText } from "@/components/ErrorText";
import { Field } from "@/components/Field";
import { colors, spacing } from "@/constants/theme";
import { useTask } from "@/hooks/useApiData";
import { useSwitcher } from "@/state/AppDataProvider";

interface CampaignSettingsProps {
  /** As it's saved now. */
  name: string;
  onRenamed: () => Promise<void>;
}

/** For the DM: rename the open campaign, or delete it. */
export function CampaignSettings({ name, onRenamed }: CampaignSettingsProps) {
  const { campaignId, request, deleteCampaign } = useSwitcher();
  const [draft, setDraft] = useState(name);
  const task = useTask();

  const rename = (nameToSend = draft) =>
    task.run(async () => {
      if (!nameToSend.trim()) {
        throw new Error("Give the campaign a name");
      }

      await request(`/campaigns/${campaignId}`, { method: "PATCH", body: { name: nameToSend } });
      await onRenamed();
    });

  const remove = () =>
    task.run(async () => {
      await deleteCampaign(campaignId);
      router.dismissTo("/");
    });

  return (
    <>
      <Text style={styles.heading} accessibilityRole="header">
        Settings
      </Text>
      <View style={styles.row}>
        <Field
          label="Campaign name"
          value={draft}
          onChangeText={setDraft}
          maxLength={100}
          returnKeyType="done"
          onSubmitEditing={(event) => rename(event.nativeEvent.text)}
        />
      </View>
      <Button
        label="Save name"
        variant="secondary"
        onPress={() => rename()}
        disabled={task.busy || !draft.trim() || draft.trim() === name}
      />
      <ConfirmButton
        label="Delete campaign"
        confirmLabel="Tap again to delete its encounters and party"
        onConfirm={remove}
      />
      <ErrorText message={task.error} />
    </>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 20, fontWeight: "700", color: colors.text, marginTop: spacing.sm },
  /** Field fills the width of a row. */
  row: { flexDirection: "row" },
});
