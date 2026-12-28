/** A creature from the rulebook, the same for every DM. */
export interface Monster {
  key: string;
  name: string;
  size: string;
  type: string;
  challengeRating: number;
  ac: number;
  maxHp: number;
  initiativeBonus: number;
}

/** The credit the rules' license (CC BY 4.0) asks for. Show it wherever the monsters are shown. */
export const SRD_ATTRIBUTION =
  "This work includes material from the System Reference Document 5.2 (“SRD 5.2”) by Wizards of the Coast LLC, " +
  "available at https://www.dndbeyond.com/srd. The SRD 5.2 is licensed under the Creative Commons Attribution 4.0 " +
  "International License, available at https://creativecommons.org/licenses/by/4.0/legalcode. " +
  "Shortened to a few stats per monster, from the copy at https://open5e.com.";

/** Ignores capitals and punctuation, so "will o wisp" finds "Will-o'-Wisp". */
const toWords = (text: string) =>
  text
    .toLowerCase()
    .replace(/['‘’]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

/**
 * Monsters whose name contains every word typed, in any order. Names that start
 * with the search come first; otherwise they keep the order they were given in.
 */
export function searchMonsters(monsters: readonly Monster[], query: string): Monster[] {
  const words = toWords(query);
  const start = words.join(" ");
  const matches = monsters
    .map((monster) => ({ monster, name: toWords(monster.name).join(" ") }))
    .filter(({ name }) => words.every((word) => name.includes(word)));

  return [
    ...matches.filter(({ name }) => name.startsWith(start)),
    ...matches.filter(({ name }) => !name.startsWith(start)),
  ].map(({ monster }) => monster);
}

/** Low ratings are written as fractions: "1/8", "1/4", "1/2". */
export function formatChallengeRating(rating: number): string {
  return rating > 0 && rating < 1 ? `1/${Math.round(1 / rating)}` : String(rating);
}
