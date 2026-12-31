# @initiative/shared

Types and combat rules used by every app: the Expo app and the API.
Plain TypeScript with no UI imports, so it runs anywhere.

```bash
npm test -w @initiative/shared          # run once
npm run test:watch -w @initiative/shared
```

## What's in it

| File | What it does |
|---|---|
| `combatant.ts` | The `Combatant` type, defaults, keeping numbers valid, conditions |
| `hp.ts` | Damage, healing, temp HP, healthy / bloodied / down |
| `turnOrder.ts` | Sorting by initiative with tie-breakers |
| `character.ts` | The DM's library: saved player characters and NPCs, and adding them to an encounter |
| `dice.ts` | Dice rolls and initiative rolls (1d20 + bonus) |
| `savedEncounter.ts` | Saving and loading an encounter: a versioned format, checked on load |
| `savedRoster.ts` | The same for the library |
| `validation.ts` | Small checks for untrusted data, shared by both save formats |
| `encounter.ts` | `encounterReducer`: every change to an encounter goes through it |
| `settings.ts` | What a DM can choose for a campaign, and the defaults |
| `playerView.ts` | What a player may see and change in a shared encounter |
| `conditions.ts` | The 15 conditions and their descriptions |

## Using the reducer

```ts
import { encounterReducer, initialEncounterState } from "@initiative/shared";

const [encounter, dispatch] = useReducer(encounterReducer, initialEncounterState);

dispatch({ type: "addCombatant", combatant: { id: randomUUID(), name: "Goblin", hp: 7, ac: 15 } });
dispatch({ type: "startCombat" });
dispatch({ type: "applyDamage", id, amount: 5 });
dispatch({ type: "nextTurn" });
```

## Rules

**HP**
- Damage comes out of temp HP first, then HP. HP never goes below 0.
- Healing caps at max HP and never adds temp HP.
- Temp HP doesn't stack: the higher amount wins.
- Bloodied means at or below half of max HP. Down means 0 HP.

**Turn order**: highest initiative first. Ties go to the higher initiative bonus, then player characters before NPCs, then name, then id.

**Turns and rounds**
- Round 0 means combat hasn't started. `startCombat` gives the first combatant who can act round 1.
- **NPCs at 0 HP are skipped**, unless the campaign's settings say otherwise. Player characters at 0 HP still get their turn, because that's when they roll death saves. If every combatant is a downed NPC, turns move normally so combat never gets stuck.
- Going past the last combatant starts the next round. Going back from the first combatant returns to the end of the previous round, but never before round 1.
- If the active combatant is removed (for example, killed on their turn), the turn passes to the next one who can act. If that wraps around, a new round starts.
- Removing everyone ends combat.

**Conditions**: adding a condition twice does nothing. Exhaustion stores a level from 1 to 6, and adding it again changes the level.

**Rolling initiative**: 1d20 + the initiative bonus. `rollNpcInitiatives` rolls for every NPC, and the `setInitiatives` action applies all the results with one re-sort.

**Library**: saved player characters (the party) and NPCs, with a name, AC, max HP and initiative bonus, kept sorted by name. Whether one is a PC or NPC is fixed once it's saved. Adding the party makes a full-HP combatant for each character not already in the encounter, linked back by `characterId`. Initiative starts at 0, since players roll their own.

A saved NPC is a template that can be added many times. Each copy gets its own initiative roll and a name that can be told apart ("Goblin 1", "Goblin 2"), carrying on from the highest number already in the fight.

**Custom conditions** (Blessed, Hunter's Mark, Concentrating): a name of up to 30 characters and an optional note of up to 60. Names are matched without caring about capitals, so "bless" and "Bless" are the same condition, and adding one again updates its note. A custom condition named after a standard one ("prone") is stored as the standard one. `customConditionSuggestions` lists the custom conditions already used in the encounter, for quick reuse.

**DM and players**: the DM sees and changes everything. Players see every player character in full, but only a monster's name, initiative, conditions (without notes) and whether it's healthy, bloodied or down. They can change their own character's HP, conditions, initiative, name and stats, and nothing else. Whether it's a PC or NPC, and which saved character it is, stay with the DM, because those decide who plays it.

## Design decisions

- **Pure functions, no side effects.** The reducer doesn't make ids, roll dice, read the clock, or save anything. Dice functions take the random source as an argument, so tests can fix the rolls and the reducer only ever receives the results. The caller passes ids in. That keeps it easy to test, and the API can run the same rules to check what clients send.
- **Track whose turn it is by id, not position.** Positions change whenever the list is re-sorted or someone joins mid-combat. An id doesn't.
- **The combatant list is always kept sorted**, so screens can just render it.
- **Actions that don't apply are ignored, not errors.** An unknown id or "next turn" before combat starts returns the same state object. Reducers shouldn't throw, and React skips re-rendering when the state object hasn't changed.
- **Bad numbers are fixed, not rejected.** HP is kept between 0 and max HP, and decimals are dropped. A `NaN` from an empty text field leaves the old value in place.
- **Saved data is checked, not trusted.** It may come from an older app version, a hand-edited file or, later, the network. The top level must be right or nothing loads. Below that, loading repairs what it can: bad numbers get defaults, unknown conditions are dropped, and a combatant with no id or name is skipped, so one broken entry can't lose the rest. Saves carry a version number so a future format change can migrate old saves.
- **Fully deterministic tie-breaks**, so the DM's device and a player's device always show the same order once syncing exists.
- **Text is compared by character code, not `localeCompare`**, because locale rules can differ between phones, browsers and Node.

## Not handled yet

- Death saving throws, instant death from massive damage, and concentration checks.
- Exhaustion side effects (for example, halved max HP at level 4). The descriptions follow the 2014 rules; the 2024 rules work differently.
- Conditions that end automatically after a number of rounds.
