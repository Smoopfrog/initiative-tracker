import { router, Stack } from "expo-router";
import { Button } from "@/components/Button";
import { EncounterProvider } from "@/state/EncounterProvider";

export default function RootLayout() {
  return (
    <EncounterProvider>
      <Stack>
        <Stack.Screen
          name="index"
          options={{
            title: "Encounter",
            headerRight: () => (
              <Button
                label="Add"
                variant="text"
                accessibilityLabel="Add combatant"
                onPress={() => router.push("/combatant/new")}
              />
            ),
          }}
        />
        <Stack.Screen
          name="combatant/new"
          options={{ presentation: "modal", title: "Add combatant" }}
        />
        <Stack.Screen name="combatant/[id]/index" options={{ presentation: "modal" }} />
        <Stack.Screen name="combatant/[id]/conditions" options={{ presentation: "modal" }} />
      </Stack>
    </EncounterProvider>
  );
}
