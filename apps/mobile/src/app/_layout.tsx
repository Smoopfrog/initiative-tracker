import { Stack } from "expo-router";
import { EncounterProvider } from "@/state/EncounterProvider";

export default function RootLayout() {
  return (
    <EncounterProvider>
      <Stack>
        <Stack.Screen name="index" options={{ title: "Encounter" }} />
      </Stack>
    </EncounterProvider>
  );
}
