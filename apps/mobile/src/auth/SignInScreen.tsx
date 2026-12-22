import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ApiError } from "@/api/errors";
import { Button } from "@/components/Button";
import { Field } from "@/components/Field";
import { colors, spacing } from "@/constants/theme";
import { useAuth, type AuthMode } from "./AuthProvider";

const TEXT = {
  "sign-in": {
    title: "Sign in",
    submit: "Sign in",
    switchTo: "sign-up",
    switchLabel: "New here? Create an account",
  },
  "sign-up": {
    title: "Create an account",
    submit: "Create account",
    switchTo: "sign-in",
    switchLabel: "Already have an account? Sign in",
  },
} as const;

export function SignInScreen() {
  const { authenticate } = useAuth();
  const [mode, setMode] = useState<AuthMode>("sign-in");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const text = TEXT[mode];
  const fields = error instanceof ApiError ? error.fields : {};
  const hasFieldErrors = Object.keys(fields).length > 0;

  const submit = async (passwordToSend = password) => {
    if (busy) {
      return;
    }

    setBusy(true);
    setError(null);

    try {
      await authenticate(mode, username, passwordToSend);
    } catch (caught) {
      setError(caught instanceof Error ? caught : new Error("Something went wrong"));
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View>
            <Text style={styles.app}>Initiative Tracker</Text>
            <Text style={styles.title} accessibilityRole="header">
              {text.title}
            </Text>
          </View>
          <View style={styles.row}>
            <Field
              label="Username"
              value={username}
              onChangeText={setUsername}
              error={fields.username}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="username"
              maxLength={30}
            />
          </View>
          <View style={styles.row}>
            <Field
              label="Password"
              value={password}
              onChangeText={setPassword}
              error={fields.password}
              secureTextEntry
              autoCapitalize="none"
              autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
              // The state can be a keystroke behind here, which would cut the password short.
              onSubmitEditing={(event) => submit(event.nativeEvent.text)}
            />
          </View>
          {error && !hasFieldErrors ? (
            <Text style={styles.error} accessibilityRole="alert">
              {error.message}
            </Text>
          ) : null}
          {mode === "sign-up" ? (
            <Text style={styles.hint}>
              At least 8 characters. There&apos;s no password reset yet, so keep it somewhere safe.
            </Text>
          ) : null}
          <Button label={busy ? "One moment…" : text.submit} onPress={() => submit()} disabled={busy} />
          <Button
            label={text.switchLabel}
            variant="text"
            onPress={() => {
              setMode(text.switchTo);
              setError(null);
            }}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: {
    flexGrow: 1,
    justifyContent: "center",
    gap: spacing.lg,
    padding: spacing.xl,
    width: "100%",
    maxWidth: 440,
    alignSelf: "center",
  },
  /** Field fills the width of a row. */
  row: { flexDirection: "row" },
  app: { fontSize: 15, fontWeight: "600", color: colors.primary },
  title: { fontSize: 28, fontWeight: "700", color: colors.text },
  hint: { fontSize: 14, color: colors.textMuted },
  error: { fontSize: 15, color: colors.hpDown },
});
