import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { maxHpSchema, nameSchema, signedSchema, statSchema } from "../schemas";

export const MONSTER_FILE = fileURLToPath(new URL("../../data/monsters.json", import.meta.url));

export const monsterSchema = z.object({
  /** Open5e's id, which stays the same between downloads. */
  key: z.string().min(1),
  name: nameSchema,
  size: z.string().min(1),
  type: z.string().min(1),
  challengeRating: z.number().min(0).max(30),
  ac: statSchema,
  maxHp: maxHpSchema,
  initiativeBonus: signedSchema,
});

/** A monster from the rulebook, as opposed to an NPC a DM saved. */
export type Monster = z.infer<typeof monsterSchema>;

export const monsterFileSchema = z.object({
  attribution: z.string().min(1),
  // Loading removes monsters that aren't listed, so an empty list must never get through.
  monsters: z.array(monsterSchema).min(1),
});

export type MonsterFile = z.infer<typeof monsterFileSchema>;

export async function readMonsterFile(file = MONSTER_FILE): Promise<MonsterFile> {
  return monsterFileSchema.parse(JSON.parse(await readFile(file, "utf8")));
}
