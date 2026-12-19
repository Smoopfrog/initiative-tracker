import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Store } from "./store";

export type ParseResult<State> =
  | { ok: true; state: State; skipped: number }
  | { ok: false; error: string };

interface AsyncStorageStoreOptions<State> {
  key: string;
  /** Used in warnings, e.g. "encounter". */
  label: string;
  serialize: (state: State) => string;
  parse: (text: string) => ParseResult<State>;
}

/** Saves on the device: AsyncStorage on iOS and Android, localStorage on web. */
export function createAsyncStorageStore<State>({
  key,
  label,
  serialize,
  parse,
}: AsyncStorageStoreOptions<State>): Store<State> {
  /** Where unreadable data is moved, so a bad save is kept for debugging instead of overwritten. */
  const unreadableKey = `${key}/unreadable`;

  return {
    async load() {
      const text = await AsyncStorage.getItem(key);

      if (text === null) {
        return null;
      }

      const result = parse(text);

      if (!result.ok) {
        console.warn(`Couldn't read the saved ${label}: ${result.error}. Starting fresh.`);
        await AsyncStorage.setItem(unreadableKey, text);
        return null;
      }

      if (result.skipped > 0) {
        console.warn(`Skipped ${result.skipped} unreadable item(s) in the saved ${label}.`);
      }

      return result.state;
    },

    async save(state) {
      await AsyncStorage.setItem(key, serialize(state));
    },
  };
}
