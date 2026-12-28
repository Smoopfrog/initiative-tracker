import { describe, expect, it } from "vitest";
import { formatChallengeRating, searchMonsters, type Monster } from "./monster";

const monsters = [
  "Adult Red Dragon",
  "Giant Rat",
  "Goblin Boss",
  "Hobgoblin Warrior",
  "Rat",
  "Will-o'-Wisp",
].map(
  (name): Monster => ({
    key: name,
    name,
    size: "Small",
    type: "Fey",
    challengeRating: 1,
    ac: 10,
    maxHp: 10,
    initiativeBonus: 0,
  })
);

const search = (query: string) => searchMonsters(monsters, query).map((m) => m.name);

describe("searchMonsters", () => {
  it("puts names that start with the search first", () => {
    expect(search("rat")).toEqual(["Rat", "Giant Rat"]);
    expect(search("GOBLIN")).toEqual(["Goblin Boss", "Hobgoblin Warrior"]);
  });

  it("matches words in any order, and part of a word", () => {
    expect(search("dragon red")).toEqual(["Adult Red Dragon"]);
    expect(search("dragon re")).toEqual(["Adult Red Dragon"]);
    expect(search("dragon blue")).toEqual([]);
  });

  it("ignores punctuation, including the curly quotes phones type", () => {
    for (const query of ["will o wisp", "Will-o’-wisp", "will-o'"]) {
      expect(search(query)).toEqual(["Will-o'-Wisp"]);
    }
  });

  it("returns everything in order for an empty search", () => {
    expect(search("  ")).toEqual(monsters.map((m) => m.name));
  });
});

describe("formatChallengeRating", () => {
  it("writes low ratings as fractions", () => {
    expect([0, 0.125, 0.25, 0.5, 1, 30].map(formatChallengeRating)).toEqual([
      "0",
      "1/8",
      "1/4",
      "1/2",
      "1",
      "30",
    ]);
  });
});
