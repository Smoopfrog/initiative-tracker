import Constants from "expo-constants";
import { Platform } from "react-native";

const API_PORT = 3000;

/**
 * In development the API runs on the same computer as Expo, so use the address
 * the app itself was loaded from. On a phone, "localhost" would be the phone.
 * Set EXPO_PUBLIC_API_URL to use an API somewhere else.
 */
function findApiUrl(): string {
  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL;
  }

  const host =
    Platform.OS === "web"
      ? window.location.hostname
      : Constants.expoConfig?.hostUri?.split(":")[0];

  return `http://${host || "localhost"}:${API_PORT}`;
}

export const API_URL = findApiUrl();
