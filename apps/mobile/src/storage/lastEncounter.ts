import AsyncStorage from "@react-native-async-storage/async-storage";

/** Per user, because two people can take turns on one device. */
const encounterKey = (userId: string) => `initiative-tracker/last-encounter/${userId}`;
const campaignKey = (userId: string) => `initiative-tracker/last-campaign/${userId}`;

interface LastEncounter {
  encounterId: string | null;
  /** Where to look if the DM has moved on to another encounter since. */
  campaignId: string | null;
}

/** The encounter this user had open last on this device, so a player goes straight back to it. */
export async function loadLastEncounter(userId: string): Promise<LastEncounter> {
  const [encounterId, campaignId] = await Promise.all([
    AsyncStorage.getItem(encounterKey(userId)),
    AsyncStorage.getItem(campaignKey(userId)),
  ]);
  return { encounterId, campaignId };
}

export async function saveLastEncounter(userId: string, encounterId: string, campaignId: string) {
  await Promise.all([
    AsyncStorage.setItem(encounterKey(userId), encounterId),
    AsyncStorage.setItem(campaignKey(userId), campaignId),
  ]);
}
