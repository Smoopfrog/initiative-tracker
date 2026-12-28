import type { Character, EncounterAction, NewCombatant, RosterAction } from "@initiative/shared";

const demoCharacters = {
  pip: { kind: "pc", name: "Pip", ac: 15, maxHp: 27, initiativeBonus: 4 },
  thorin: { kind: "pc", name: "Thorin", ac: 18, maxHp: 44, initiativeBonus: 1 },
  lyra: { kind: "pc", name: "Lyra", ac: 12, maxHp: 22, initiativeBonus: 3 },
  goblin: { kind: "npc", name: "Goblin", ac: 15, maxHp: 7, initiativeBonus: 2 },
  goblinBoss: { kind: "npc", name: "Goblin Boss", ac: 17, maxHp: 21, initiativeBonus: 2 },
} as const satisfies Record<string, Omit<Character, "id">>;

type DemoKey = keyof typeof demoCharacters;

interface Demo {
  /** Do these first, since the combatants link to the characters. */
  roster: RosterAction[];
  encounter: EncounterAction[];
}

/**
 * A sample fight and the library it came from, offered on an empty encounter so
 * there's something to try. It's a list of real actions rather than a finished
 * state, so it goes through the reducers like any other change and can never get
 * out of step with the rules. Characters already in the library are used as they
 * are, so loading the demo again doesn't save them twice.
 */
export function createDemo(library: readonly Character[], newId: () => string): Demo {
  const roster: RosterAction[] = [];

  const characterIds = new Map<DemoKey, string>();

  for (const key of Object.keys(demoCharacters) as DemoKey[]) {
    const { kind, name } = demoCharacters[key];
    const saved = library.find((c) => c.kind === kind && c.name.toLowerCase() === name.toLowerCase());
    const id = saved?.id ?? newId();
    characterIds.set(key, id);

    if (!saved) {
      roster.push({ type: "addCharacter", character: { id, ...demoCharacters[key] } });
    }
  }

  const add = (
    key: DemoKey,
    combatant: Pick<NewCombatant, "id" | "initiative"> & Partial<NewCombatant>
  ): EncounterAction => ({
    type: "addCombatant",
    combatant: {
      ...demoCharacters[key],
      // Only player characters stay linked to the library.
      ...(demoCharacters[key].kind === "pc" ? { characterId: characterIds.get(key) } : {}),
      ...combatant,
    },
  });

  return {
    roster,
    encounter: [
      add("pip", { id: "pip", initiative: 20 }),
      add("thorin", { id: "thorin", initiative: 17, hp: 38 }),
      { type: "grantTempHp", id: "thorin", amount: 5 },
      add("goblinBoss", { id: "goblin-boss", initiative: 14 }),
      add("lyra", { id: "lyra", initiative: 12, hp: 9 }),
      { type: "addCondition", id: "lyra", condition: { name: "Exhaustion", level: 1 } },
      {
        type: "addCondition",
        id: "pip",
        condition: { custom: true, name: "Blessed", note: "from Lyra" },
      },
      add("goblin", { id: "goblin-1", name: "Goblin 1", initiative: 9 }),
      { type: "addCondition", id: "goblin-1", condition: { name: "Prone" } },
      add("goblin", { id: "goblin-2", name: "Goblin 2", initiative: 9, hp: 0 }),
    ],
  };
}
