import { ScrollView, StyleSheet } from "react-native";
import { router, Stack } from "expo-router";
import { Button } from "@/components/Button";
import { CampaignPlayers } from "@/components/CampaignPlayers";
import { CampaignSettings } from "@/components/CampaignSettings";
import { ErrorText } from "@/components/ErrorText";
import { OwnEncounters } from "@/components/OwnEncounters";
import { dismissKeyboardMode } from "@/constants/keyboards";
import { colors, spacing } from "@/constants/theme";
import { useApiData } from "@/hooks/useApiData";
import { useSwitcher } from "@/state/AppDataProvider";
import type { CampaignList, EncounterList } from "@/state/appRemote";

/** For the DM: the open campaign's encounters, players, join code and settings. */
export default function CampaignScreen() {
  const { campaignId } = useSwitcher();
  const campaigns = useApiData<CampaignList>("/campaigns");
  const encounters = useApiData<EncounterList>("/encounters");
  const campaign = campaigns.data?.campaigns.find((c) => c.id === campaignId);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={dismissKeyboardMode}
      automaticallyAdjustKeyboardInsets
    >
      <Stack.Screen
        options={{
          title: campaign?.name ?? "Campaign",
          headerRight: () => (
            <Button
              label="Switch or join"
              variant="text"
              accessibilityLabel="Switch or join campaign"
              onPress={() => router.push("/campaigns")}
            />
          ),
        }}
      />
      <ErrorText message={campaigns.error ?? encounters.error} />
      {encounters.data ? (
        <OwnEncounters
          encounters={encounters.data.encounters.filter((e) => e.campaignId === campaignId)}
        />
      ) : null}
      <CampaignPlayers />
      {campaign ? (
        <CampaignSettings key={campaign.id} name={campaign.name} onRenamed={campaigns.reload} />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.md },
});
