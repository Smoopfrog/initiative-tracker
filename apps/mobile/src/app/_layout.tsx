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
  const { data } = useEncounter();
  const isDm = data.role === "dm";

  // On iOS 26+ the default header is see-through, and screens start underneath it.
  return (
    <Stack screenOptions={{ headerTransparent: false }}>
      <Stack.Screen
        name="index"
        options={{
          title: data.encounterName,
          headerLeft: () =>
            isDm ? (
              <Button label="Library" variant="text" onPress={() => router.push("/library")} />
            ) : (
              <Button
                label="Campaigns"
                variant="text"
                onPress={() => router.push("/campaigns")}
              />
            ),
          headerRight: () =>
            isDm ? (
              <Button
                label="Add"
                variant="text"
                accessibilityLabel="Add to encounter"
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
      <Stack.Screen name="campaigns" options={{ title: "Campaigns" }} />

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
        <Stack.Screen name="campaign" options={{ title: "Campaign" }} />
        <Stack.Screen
          name="edit-campaign"
          options={{
            presentation: "modal",
            title: "Edit campaign",
            headerLeft: () => <CloseModalButton label="Close" />,
          }}
        />
        <Stack.Screen
          name="edit-encounter"
          options={{
            presentation: "modal",
            title: "Edit encounter",
            headerLeft: () => <CloseModalButton label="Close" />,
          }}
        />
        <Stack.Screen
          name="combatant/new"
          options={{
            presentation: "modal",
            title: "Add to encounter",
            headerLeft: () => <CloseModalButton label="Cancel" />,
          }}
        />
        <Stack.Screen
          name="initiative"
          options={{
            presentation: "modal",
            title: "Initiative",
            headerLeft: () => <CloseModalButton label="Cancel" />,
          }}
        />
        <Stack.Screen name="library/index" options={{ title: "Library" }} />
        <Stack.Screen
          name="library/new"
          options={{
            presentation: "modal",
            title: "Add to library",
            headerLeft: () => <CloseModalButton label="Cancel" />,
          }}
        />
        <Stack.Screen
          name="library/[id]"
          options={{ presentation: "modal", headerLeft: () => <CloseModalButton label="Close" /> }}
        />
      </Stack.Protected>
    </Stack>
  );
}
