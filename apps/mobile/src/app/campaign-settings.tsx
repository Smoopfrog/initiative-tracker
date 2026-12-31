import { useState } from "react";
import type { CampaignSettings } from "@initiative/shared";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { ConfirmButton } from "@/components/ConfirmButton";
import { ErrorText } from "@/components/ErrorText";
import { Field } from "@/components/Field";
import { SettingRow } from "@/components/SettingRow";
import { HeaderSaveButton } from "@/components/SaveButton";
import { colors, spacing } from "@/constants/theme";
import { useApiData, useTask } from "@/hooks/useApiData";
import { useSwitcher } from "@/state/AppDataProvider";
import type { CampaignList } from "@/state/appRemote";
import { changedFields } from "@/utils/changedFields";
import { closeModal } from "@/utils/navigation";

interface Setting {
  key: keyof CampaignSettings;
  title: string;
  on: string;
  off: string;
}

const sections: { heading: string; settings: Setting[] }[] = [
  {
    heading: "What players see",
    settings: [
      {
        key: "monsterHealthBars",
        title: "Monster health bars",
        on: "Players see a rough bar, never the numbers.",
        off: "Players see only Healthy, Bloodied or Down.",
      },
      {
        key: "monsterConditions",
        title: "Monster conditions",
        on: "Players see them, but not your notes.",
        off: "Only you see them.",
      },
      {
        key: "partyHp",
        title: "Each other's HP",
        on: "Players see the whole party's HP.",
        off: "Players see their own HP. For the rest of the party, only Healthy, Bloodied or Down.",
      },
    ],
  },
  {
    heading: "Rules",
    settings: [
      {
        key: "playersEditStats",
        title: "Players manage their characters",
        on: "They can bring their own characters, add them to the fight, and change their name and stats.",
        off: "Players pick from your Library, and still change their character's HP, conditions and initiative.",
      },
      {
        key: "skipDownedMonsters",
        title: "Skip downed monsters",
        on: "Monsters at 0 HP don't get a turn.",
        off: "Monsters at 0 HP still get a turn.",
      },
    ],
  },
];

/** For the DM: the open campaign's name and settings, or delete it. */
export default function CampaignSettingsScreen() {
  const { campaignId, request, deleteCampaign } = useSwitcher();
  const { data, error } = useApiData<CampaignList>("/campaigns");
  /** Null until it's edited, so the saved name shows as soon as it loads. */
  const [draft, setDraft] = useState<string | null>(null);
  const [edited, setEdited] = useState<Partial<CampaignSettings>>({});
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
  const settings = { ...campaign.settings, ...edited };

  const save = (nameToSend = name) =>
    task.run(async () => {
      if (!nameToSend.trim()) {
        throw new Error("Give the campaign a name");
      }

      await request(`/campaigns/${campaignId}`, {
        method: "PATCH",
        body: { name: nameToSend, settings: changedFields(campaign.settings, edited) },
      });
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
      <HeaderSaveButton onPress={() => save()} />

      <View style={styles.row}>
        <Field
          label="Campaign name"
          value={name}
          onChangeText={setDraft}
          maxLength={100}
          returnKeyType="done"
          onSubmitEditing={(event) => save(event.nativeEvent.text)}
        />
      </View>

      {sections.map(({ heading, settings: shown }) => (
        <View key={heading} style={styles.section}>
          <Text style={styles.heading} accessibilityRole="header">
            {heading}
          </Text>
          {shown.map(({ key, title, on, off }) => (
            <SettingRow
              key={key}
              title={title}
              details={settings[key] ? on : off}
              value={settings[key]}
              onChange={(value) => setEdited((current) => ({ ...current, [key]: value }))}
            />
          ))}
        </View>
      ))}

      <ErrorText message={task.error ?? error} />
      <ConfirmButton
        label="Delete campaign"
        confirmLabel="Tap again to delete its encounters and party"
        onConfirm={remove}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.xl },
  section: { gap: spacing.md },
  heading: { fontSize: 20, fontWeight: "700", color: colors.text },
  /** Field fills the width of a row. */
  row: { flexDirection: "row" },
  text: { fontSize: 15, color: colors.textMuted },
});
