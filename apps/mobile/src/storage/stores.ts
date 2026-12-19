import {
  deserializeEncounter,
  deserializeRoster,
  serializeEncounter,
  serializeRoster,
} from "@initiative/shared";
import { createAsyncStorageStore } from "./asyncStorageStore";

export const encounterStore = createAsyncStorageStore({
  key: "initiative-tracker/encounter",
  label: "encounter",
  serialize: serializeEncounter,
  parse: (text) => {
    const result = deserializeEncounter(text);
    return result.ok ? { ok: true, state: result.state, skipped: result.skippedCombatants } : result;
  },
});

export const rosterStore = createAsyncStorageStore({
  key: "initiative-tracker/roster",
  label: "party roster",
  serialize: serializeRoster,
  parse: (text) => {
    const result = deserializeRoster(text);
    return result.ok ? { ok: true, state: result.state, skipped: result.skippedCharacters } : result;
  },
});
