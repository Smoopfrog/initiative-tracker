import AsyncStorage from "@react-native-async-storage/async-storage";

/** Per user, because two people can take turns on one device. */
const keyFor = (userId: string) => `initiative-tracker/last-encounter/${userId}`;

/** The encounter this user had open last on this device, so a player goes straight back to it. */
export const loadLastEncounter = (userId: string) => AsyncStorage.getItem(keyFor(userId));

export const saveLastEncounter = (userId: string, encounterId: string) =>
  AsyncStorage.setItem(keyFor(userId), encounterId);
