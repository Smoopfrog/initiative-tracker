import { router, Stack } from "expo-router";
import { AuthProvider, useAuth } from "@/auth/AuthProvider";
import { SignInScreen } from "@/auth/SignInScreen";
import { Button } from "@/components/Button";
import { AppDataProvider } from "@/state/AppDataProvider";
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
      {/* On iOS 26+ the default header is see-through, and screens start underneath it. */}
      <Stack screenOptions={{ headerTransparent: false }}>
        <Stack.Screen
          name="index"
          options={{
            title: "Encounter",
            headerLeft: () => (
              <Button label="Party" variant="text" onPress={() => router.push("/party")} />
            ),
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
          options={{
            presentation: "modal",
            title: "Add combatant",
            headerLeft: () => <CloseModalButton label="Cancel" />,
          }}
        />
        <Stack.Screen
          name="combatant/[id]/index"
          options={{ presentation: "modal", headerLeft: () => <CloseModalButton label="Close" /> }}
        />
        <Stack.Screen name="combatant/[id]/conditions" options={{ presentation: "modal" }} />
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
      </Stack>
    </AppDataProvider>
  );
}
