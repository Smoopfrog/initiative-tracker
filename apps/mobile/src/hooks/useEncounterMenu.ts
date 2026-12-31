import { router } from "expo-router";
import { rollNpcInitiatives } from "@initiative/shared";
import type { MenuAction, MenuItem } from "@/components/HeaderMenu";
import { useAddParty } from "@/hooks/useAddParty";
import { useTask } from "@/hooks/useApiData";
import { useDmEncounter, useSwitcher } from "@/state/AppDataProvider";

/** What the DM's menu offers on the encounter screen, which depends on how the fight is going. */
export function useEncounterMenu() {
  const { state, dispatch, isLive } = useDmEncounter();
  const { encounterId, goLive } = useSwitcher();
  const addParty = useAddParty();
  const task = useTask();

  const npcCount = state.combatants.filter((c) => c.kind === "npc").length;
  const hasCombatants = state.combatants.length > 0;

  const add: MenuItem[] = [
    { label: "Add to encounter", icon: "plus", onPress: () => router.push("/combatant/new") },
  ];

  if (addParty) {
    add.push({ ...addParty, icon: "person.2" });
  }

  const initiative: MenuItem[] = [];

  // Changing everyone mid-fight would reshuffle the order, so this is only offered before combat.
  if (state.round === 0 && hasCombatants) {
    initiative.push({
      label: "Enter initiative",
      icon: "list.number",
      onPress: () => router.push("/initiative"),
    });

    if (npcCount > 0) {
      initiative.push({
        label: "Roll NPC initiative",
        icon: "dice",
        onPress: () =>
          dispatch({ type: "setInitiatives", initiatives: rollNpcInitiatives(state.combatants) }),
      });
    }
  }

  const places: MenuItem[] = [
    { label: "Library", icon: "books.vertical", onPress: () => router.push("/library") },
    {
      label: "Campaign",
      details: "Encounters, players and join code",
      icon: "map",
      onPress: () => router.push("/campaign"),
    },
    {
      label: "Campaign settings",
      icon: "gearshape",
      onPress: () => router.push("/campaign-settings"),
    },
    {
      label: "Your characters",
      details: "The ones you play yourself",
      icon: "person",
      onPress: () => router.push("/characters"),
    },
  ];

  // These are groups so they take a second tap: a slip would give the fight away, or wipe it.
  const careful: MenuItem[] = [];

  if (!isLive) {
    careful.push({
      label: "Show to players",
      icon: "eye",
      items: [
        { label: "Show this encounter now", onPress: () => task.run(() => goLive(encounterId)) },
      ],
    });
  }

  if (hasCombatants) {
    const removeEveryone: MenuAction = {
      label: "Remove everyone",
      destructive: true,
      onPress: () => dispatch({ type: "clearEncounter" }),
    };
    const removeNpcs: MenuAction = {
      label: `Remove ${npcCount} NPC${npcCount === 1 ? "" : "s"}`,
      destructive: true,
      onPress: () => dispatch({ type: "clearNpcs" }),
    };

    careful.push({
      label: "Clear encounter",
      icon: "trash",
      destructive: true,
      items: npcCount > 0 ? [removeNpcs, removeEveryone] : [removeEveryone],
    });
  }

  return { sections: [add, initiative, places, careful], error: task.error };
}
