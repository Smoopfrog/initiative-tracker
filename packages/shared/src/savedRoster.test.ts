import { describe, expect, it } from "vitest";
import { initialRosterState, rosterReducer, type RosterAction } from "./character";
import { deserializeRoster, parseSavedRoster, serializeRoster, type RosterLoadResult } from "./savedRoster";

const loaded = (result: RosterLoadResult) => {
  if (!result.ok) throw new Error(`Expected a successful load: ${result.error}`);
  return result;
};

describe("saving and loading the roster", () => {
  it("gets back exactly what was saved", () => {
    const state = (
      [
        { type: "addCharacter", character: { id: "pip", kind: "pc", name: "Pip", ac: 15, maxHp: 27, initiativeBonus: 4 } },
        { type: "addCharacter", character: { id: "ogre", kind: "npc", name: "Ogre", ac: 12, maxHp: 22, initiativeBonus: -1 } },
      ] satisfies RosterAction[]
    ).reduce(rosterReducer, initialRosterState);

    expect(loaded(deserializeRoster(serializeRoster(state))).state).toEqual(state);
  });

  it.each([
    ["text that isn't JSON", "nope"],
    ["an unknown version", JSON.stringify({ version: 2, roster: { characters: [] } })],
    ["a missing character list", JSON.stringify({ version: 1, roster: {} })],
  ])("rejects %s", (_, text) => {
    expect(deserializeRoster(text).ok).toBe(false);
  });

  it("skips broken characters and repairs numbers", () => {
    const result = loaded(
      parseSavedRoster({
        version: 1,
        roster: {
          characters: [
            { id: "pip", name: "Pip", ac: "high", maxHp: -5 },
            { name: "No id" },
            { id: "pip", name: "Repeat" },
            7,
          ],
        },
      })
    );

    expect(result.state.characters).toEqual([
      { id: "pip", kind: "pc", name: "Pip", ac: 10, maxHp: 1, initiativeBonus: 0 },
    ]);
    expect(result.skippedCharacters).toBe(3);
  });
});
