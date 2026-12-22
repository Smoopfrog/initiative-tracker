import { FlatList, StyleSheet } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { dndConditions, isCustomCondition, type StandardCondition } from "@initiative/shared";
import { Button } from "@/components/Button";
import { ConditionRow } from "@/components/ConditionRow";
import { CustomConditions } from "@/components/CustomConditions";
import { ExhaustionLevel } from "@/components/ExhaustionLevel";
import { MissingItem } from "@/components/MissingItem";
import { colors, spacing } from "@/constants/theme";
import { useEncounter } from "@/state/AppDataProvider";
import { closeModal } from "@/utils/navigation";

/**
 * Custom conditions first, then all 15 standard ones with their descriptions.
 * Tapping a standard one turns it on or off right away.
 */
export default function ConditionsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, dispatch } = useEncounter();
  const combatant = state.combatants.find((c) => c.id === id);

  if (!combatant) {
    return <MissingItem message="This combatant isn't in the encounter." />;
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: `${combatant.name}: conditions`,
          headerRight: () => <Button label="Done" variant="text" onPress={closeModal} />,
        }}
      />
      <FlatList
        style={styles.screen}
        contentContainerStyle={styles.list}
        data={dndConditions}
        keyExtractor={(condition) => condition.name}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
        ListHeaderComponent={
          <CustomConditions
            combatant={combatant}
            combatants={state.combatants}
            dispatch={dispatch}
          />
        }
        renderItem={({ item }) => {
          const active = combatant.conditions.find(
            (c): c is StandardCondition => !isCustomCondition(c) && c.name === item.name
          );

          return (
            <ConditionRow
              condition={item}
              checked={active !== undefined}
              onToggle={() =>
                dispatch(
                  active
                    ? { type: "removeCondition", id: combatant.id, name: item.name }
                    : { type: "addCondition", id: combatant.id, condition: { name: item.name } }
                )
              }
            >
              {item.levels && active?.level !== undefined ? (
                <ExhaustionLevel
                  level={active.level}
                  levelEffects={item.levels}
                  onChange={(level) =>
                    dispatch({
                      type: "addCondition",
                      id: combatant.id,
                      condition: { name: item.name, level },
                    })
                  }
                />
              ) : null}
            </ConditionRow>
          );
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  list: { padding: spacing.lg, gap: spacing.md },
});
