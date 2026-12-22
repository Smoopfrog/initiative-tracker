import * as SecureStore from "expo-secure-store";
import type { Session } from "./session";

const KEY = "initiative-tracker.session";

/** Kept in the iOS Keychain or Android Keystore, which other apps can't read. */
export async function loadSession(): Promise<Session | null> {
  const text = await SecureStore.getItemAsync(KEY);
  return text ? (JSON.parse(text) as Session) : null;
}

export const saveSession = (session: Session) =>
  SecureStore.setItemAsync(KEY, JSON.stringify(session));

export const clearSession = () => SecureStore.deleteItemAsync(KEY);
