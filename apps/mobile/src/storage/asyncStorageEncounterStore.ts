import AsyncStorage from "@react-native-async-storage/async-storage";
import { deserializeEncounter, serializeEncounter } from "@initiative/shared";
import type { EncounterStore } from "./encounterStore";

const KEY = "initiative-tracker/encounter";
/** Where unreadable data is moved, so a bad save is kept for debugging instead of overwritten. */
const UNREADABLE_KEY = `${KEY}/unreadable`;

/** Saves on the device: AsyncStorage on iOS and Android, localStorage on web. */
export const asyncStorageEncounterStore: EncounterStore = {
  async load() {
    const text = await AsyncStorage.getItem(KEY);

    if (text === null) {
      return null;
    }

    const result = deserializeEncounter(text);

    if (!result.ok) {
      console.warn(`Couldn't read the saved encounter: ${result.error}. Starting fresh.`);
      await AsyncStorage.setItem(UNREADABLE_KEY, text);
      return null;
    }

    if (result.skippedCombatants > 0) {
      console.warn(`Skipped ${result.skippedCombatants} unreadable combatant(s) in the save.`);
    }

    return result.state;
  },

  async save(state) {
    await AsyncStorage.setItem(KEY, serializeEncounter(state));
  },
};
