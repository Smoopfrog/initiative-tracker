import { router, Stack } from "expo-router";
import { AuthProvider, useAuth } from "@/auth/AuthProvider";
import { SignInScreen } from "@/auth/SignInScreen";
import { Button } from "@/components/Button";
import { AppDataProvider, useEncounter } from "@/state/AppDataProvider";
import { closeModal } from "@/utils/navigation";

/**
 * iOS modals have no back button (you swipe down), and a reloaded web page has
 * nothing to go back to, so modals get their own close button.
 */
function CloseModalButton({ label }: { label: string }) {
  return <Button label={label} variant="text" onPress={closeModal} />;
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <SignedInApp />
    </AuthProvider>
  );
}

function SignedInApp() {
  const { session } = useAuth();

  // Still reading it from the device, which takes a moment.
  if (session === undefined) {
    return null;
  }

  if (session === null) {
    return <SignInScreen />;
  }

  // The key starts over with fresh data when a different person signs in.
  return (
    <AppDataProvider key={session.token} session={session}>
      <Screens />
    </AppDataProvider>
  );
}

function Screens() {
  const isDm = useEncounter().data.role === "dm";

  // On iOS 26+ the default header is see-through, and screens start underneath it.
  return (
    <Stack screenOptions={{ headerTransparent: false }}>
      <Stack.Screen
        name="index"
        options={{
          title: "Encounter",
          headerLeft: () =>
            isDm ? (
              <Button label="Party" variant="text" onPress={() => router.push("/party")} />
            ) : (
              <Button
                label="Encounters"
                variant="text"
                onPress={() => router.push("/encounters")}
              />
            ),
          headerRight: () =>
            isDm ? (
              <Button
                label="Add"
                variant="text"
                accessibilityLabel="Add combatant"
                onPress={() => router.push("/combatant/new")}
              />
            ) : (
              <Button
                label="Character"
                variant="text"
                accessibilityLabel="Pick your character"
                onPress={() => router.push("/character")}
              />
            ),
        }}
      />
      <Stack.Screen
        name="combatant/[id]/index"
        options={{
          presentation: "modal",
          title: "Combatant",
          headerLeft: () => <CloseModalButton label="Close" />,
        }}
      />
      <Stack.Screen name="combatant/[id]/conditions" options={{ presentation: "modal", title: "Conditions" }} />
      <Stack.Screen name="encounters" options={{ title: "Encounters" }} />

      <Stack.Protected guard={!isDm}>
        <Stack.Screen
          name="character"
          options={{
            presentation: "modal",
            title: "Your character",
            headerLeft: () => <CloseModalButton label="Close" />,
          }}
        />
      </Stack.Protected>

      <Stack.Protected guard={isDm}>
        <Stack.Screen
          name="share"
          options={{
            presentation: "modal",
            title: "Share",
            headerLeft: () => <CloseModalButton label="Close" />,
          }}
        />
        <Stack.Screen
          name="combatant/new"
          options={{
            presentation: "modal",
            title: "Add combatant",
            headerLeft: () => <CloseModalButton label="Cancel" />,
          }}
        />
        <Stack.Screen
          name="party/index"
          options={{
            title: "Party",
            headerRight: () => (
              <Button
                label="Add"
                variant="text"
                accessibilityLabel="Add character"
                onPress={() => router.push("/party/new")}
              />
            ),
          }}
        />
        <Stack.Screen
          name="party/new"
          options={{
            presentation: "modal",
            title: "Add character",
            headerLeft: () => <CloseModalButton label="Cancel" />,
          }}
        />
        <Stack.Screen
          name="party/[id]"
          options={{ presentation: "modal", headerLeft: () => <CloseModalButton label="Close" /> }}
        />
      </Stack.Protected>
    </Stack>
  );
}
