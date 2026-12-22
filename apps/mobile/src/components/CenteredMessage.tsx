import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { colors, spacing } from "@/constants/theme";

interface CenteredMessageProps {
  title?: string;
  text?: string;
  error?: string;
  children: ReactNode;
}

/** A full-screen message, for when there's nothing else to show yet. */
export function CenteredMessage({ title, text, error, children }: CenteredMessageProps) {
  return (
    <View style={styles.screen}>
      {title ? (
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
      ) : null}
      {text ? <Text style={styles.text}>{text}</Text> : null}
      {error ? (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.lg,
    padding: spacing.xl,
    backgroundColor: colors.background,
  },
  title: { fontSize: 22, fontWeight: "700", color: colors.text, textAlign: "center" },
  text: { fontSize: 16, color: colors.textMuted, textAlign: "center", maxWidth: 400 },
  error: { fontSize: 15, color: colors.hpDown, textAlign: "center", maxWidth: 400 },
});
