import { StyleSheet, Text } from "react-native";
import { colors } from "@/constants/theme";

export function ErrorText({ message }: { message: string | null }) {
  return message ? (
    <Text style={styles.error} accessibilityRole="alert">
      {message}
    </Text>
  ) : null;
}

const styles = StyleSheet.create({
  error: { fontSize: 15, color: colors.hpDown },
});
