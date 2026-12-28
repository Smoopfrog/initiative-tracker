import { writeFile } from "node:fs/promises";
import { SRD_ATTRIBUTION } from "@initiative/shared";
import { MONSTER_FILE, monsterFileSchema } from "./monsterFile";
import { fetchMonsters } from "./open5e";

/**
 * `npm run monsters:download`: refreshes data/monsters.json from Open5e. Only
 * needed when the rules change; everything else reads the file.
 */
const { attribution, monsters } = monsterFileSchema.parse({
  attribution: SRD_ATTRIBUTION,
  monsters: await fetchMonsters(),
});

// One monster per line, so a new download shows up as a readable diff.
const lines = monsters.map((monster) => `    ${JSON.stringify(monster)}`).join(",\n");

await writeFile(
  MONSTER_FILE,
  `{\n  "attribution": ${JSON.stringify(attribution)},\n  "monsters": [\n${lines}\n  ]\n}\n`
);
console.log(`Saved ${monsters.length} monsters`);
