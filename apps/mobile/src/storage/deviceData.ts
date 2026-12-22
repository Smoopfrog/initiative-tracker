import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  deserializeEncounter,
  deserializeRoster,
  initialEncounterState,
  type Character,
  type EncounterState,
} from "@initiative/shared";

const ENCOUNTER_KEY = "initiative-tracker/encounter";
const ROSTER_KEY = "initiative-tracker/roster";

export interface DeviceData {
  characters: Character[];
  encounter: EncounterState;
}

/** What the app saved on this device before accounts existed, or null if there's nothing. */
export async function loadDeviceData(): Promise<DeviceData | null> {
  const [encounterText, rosterText] = await Promise.all([
    AsyncStorage.getItem(ENCOUNTER_KEY),
    AsyncStorage.getItem(ROSTER_KEY),
  ]);
  const encounter = encounterText === null ? null : deserializeEncounter(encounterText);
  const roster = rosterText === null ? null : deserializeRoster(rosterText);

  if (encounter?.ok === false || roster?.ok === false) {
    console.warn("Some of the data saved on this device couldn't be read, so it was left there.");
  }

  const data: DeviceData = {
    characters: roster?.ok ? roster.state.characters : [],
    encounter: encounter?.ok ? encounter.state : initialEncounterState,
  };

  return data.characters.length > 0 || data.encounter.combatants.length > 0 ? data : null;
}

/** Sets imported data aside so it isn't offered again. Kept as a backup, not deleted. */
export async function archiveDeviceData(): Promise<void> {
  for (const key of [ENCOUNTER_KEY, ROSTER_KEY]) {
    const text = await AsyncStorage.getItem(key);

    if (text !== null) {
      await AsyncStorage.setItem(`${key}/imported`, text);
      await AsyncStorage.removeItem(key);
    }
  }
}
