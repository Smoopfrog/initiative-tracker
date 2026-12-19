import { FlatList, StyleSheet, Text, View } from "react-native";
import { dndConditions } from "@initiative/shared";

/**
 * Placeholder home screen. It lists the conditions from @initiative/shared
 * to prove the workspace package is wired up; the encounter screen replaces it
 * in milestone 3.
 */
export default function Index() {
  return (
    <View style={styles.container}>
      <Text style={styles.heading}>Shared package is connected</Text>
      <Text style={styles.subheading}>
        {dndConditions.length} conditions loaded from @initiative/shared
      </Text>
      <FlatList
        data={dndConditions}
        keyExtractor={(condition) => condition.name}
        renderItem={({ item }) => <Text style={styles.item}>{item.name}</Text>}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, gap: 8 },
  heading: { fontSize: 20, fontWeight: "600" },
  subheading: { fontSize: 14, color: "#666" },
  item: { fontSize: 16, paddingVertical: 6 },
});
