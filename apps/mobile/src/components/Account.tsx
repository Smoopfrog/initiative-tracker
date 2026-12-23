import { StyleSheet, Text, View } from "react-native";
import { useAuth } from "@/auth/AuthProvider";
import { ConfirmButton } from "@/components/ConfirmButton";
import { colors, spacing } from "@/constants/theme";
import { useSyncStatus } from "@/state/AppDataProvider";

/** Who's signed in, and signing out. */
export function Account() {
  const { offline } = useSyncStatus();
  const { session, signOut } = useAuth();

  return (
    <View style={styles.account}>
      <Text style={styles.text}>Signed in as {session?.user.username}</Text>
      <ConfirmButton
        label="Sign out"
        confirmLabel={offline ? "Unsaved changes will be lost. Tap again" : "Tap again to sign out"}
        onConfirm={signOut}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  account: { gap: spacing.sm, marginTop: spacing.xl },
  text: { fontSize: 15, color: colors.textMuted },
});
