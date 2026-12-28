import { writeFile } from "node:fs/promises";
import { MONSTER_FILE, monsterFileSchema } from "./monsterFile";
import { fetchMonsters } from "./open5e";

/**
 * `npm run monsters:download`: refreshes data/monsters.json from Open5e. Only
 * needed when the rules change; everything else reads the file.
 */
const ATTRIBUTION =
  "This work includes material from the System Reference Document 5.2 (“SRD 5.2”) by Wizards of the Coast LLC, " +
  "available at https://www.dndbeyond.com/srd. The SRD 5.2 is licensed under the Creative Commons Attribution 4.0 " +
  "International License, available at https://creativecommons.org/licenses/by/4.0/legalcode. " +
  "Shortened to the fields listed here, from the copy at https://open5e.com.";

const { attribution, monsters } = monsterFileSchema.parse({
  attribution: ATTRIBUTION,
  monsters: await fetchMonsters(),
});

// One monster per line, so a new download shows up as a readable diff.
const lines = monsters.map((monster) => `    ${JSON.stringify(monster)}`).join(",\n");

await writeFile(
  MONSTER_FILE,
  `{\n  "attribution": ${JSON.stringify(attribution)},\n  "monsters": [\n${lines}\n  ]\n}\n`
);
console.log(`Saved ${monsters.length} monsters`);
