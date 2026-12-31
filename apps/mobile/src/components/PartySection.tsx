import { StyleSheet, Text, View } from "react-native";
import { randomUUID } from "expo-crypto";
import { partyMemberFor, type Combatant } from "@initiative/shared";
import { Button } from "@/components/Button";
import { colors, spacing } from "@/constants/theme";
import { useDmEncounter, useRoster } from "@/state/AppDataProvider";

/** For the DM: whether a player character is in the campaign's party, and a way to add them. */
export function PartySection({ combatant }: { combatant: Combatant }) {
  const { state, dispatch } = useDmEncounter();
  const { state: roster, dispatch: dispatchRoster } = useRoster();
  // Someone's own character leaves the party when they stop playing it here.
  const member = roster.characters.find((c) => c.id === combatant.characterId);

  const save = () => {
    const { character, isNew } = partyMemberFor(
      combatant,
      roster.characters,
      state.combatants,
      randomUUID()
    );

    if (isNew) {
      dispatchRoster({ type: "addCharacter", character });
    }

    dispatch({
      type: "updateCombatant",
      id: combatant.id,
      changes: { characterId: character.id },
    });
  };

  return (
    <View style={styles.section}>
      <Text style={styles.heading} accessibilityRole="header">
        Party
      </Text>
      <Text style={styles.text}>
        {member?.player
          ? `${combatant.name} is ${member.player}'s own character.`
          : member
            ? `${combatant.name} is in this campaign's party, so a player can pick them.`
            : `Players can't pick ${combatant.name} until they're saved to this campaign's party.`}
      </Text>
      {member ? null : <Button label="Save to party" variant="secondary" onPress={save} />}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.lg },
  heading: { fontSize: 20, fontWeight: "700", color: colors.text },
  text: { fontSize: 15, color: colors.textMuted },
});
