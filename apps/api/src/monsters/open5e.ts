import type { Monster } from "@initiative/shared";
import { z } from "zod";
import { monsterSchema } from "./monsterFile";

const FIELDS = "key,name,size,type,challenge_rating,armor_class,hit_points,initiative_bonus";
const FIRST_PAGE = `https://api.open5e.com/v2/creatures/?document__key=srd-2024&limit=100&fields=${FIELDS}`;

const pageSchema = z.object({
  count: z.int(),
  next: z.url().nullable(),
  results: z.array(
    z.object({
      key: z.string(),
      name: z.string(),
      size: z.object({ name: z.string() }),
      type: z.object({ name: z.string() }),
      challenge_rating: z.number(),
      armor_class: z.number(),
      hit_points: z.number(),
      initiative_bonus: z.number(),
    })
  ),
});

/** Every 2024 monster on Open5e, in our own shape. Throws rather than return part of the list. */
export async function fetchMonsters(fetchPage: typeof fetch = fetch): Promise<Monster[]> {
  const monsters = new Map<string, Monster>();
  const visited = new Set<string>();
  let url: string | null = FIRST_PAGE;
  let expected = 0;

  while (url) {
    if (visited.has(url)) {
      throw new Error(`Open5e sent the same page twice: ${url}`);
    }

    visited.add(url);
    const response: Response = await fetchPage(url, { signal: AbortSignal.timeout(30_000) });

    if (!response.ok) {
      throw new Error(`Open5e answered ${response.status} for ${url}`);
    }

    const page = pageSchema.parse(await response.json());

    for (const creature of page.results) {
      monsters.set(
        creature.key,
        monsterSchema.parse({
          key: creature.key,
          name: creature.name,
          size: creature.size.name,
          type: creature.type.name,
          challengeRating: creature.challenge_rating,
          ac: creature.armor_class,
          maxHp: creature.hit_points,
          initiativeBonus: creature.initiative_bonus,
        })
      );
    }

    expected = page.count;
    url = page.next;
  }

  if (monsters.size !== expected) {
    throw new Error(`Open5e has ${expected} monsters but sent ${monsters.size}`);
  }

  return [...monsters.values()].toSorted((a, b) => (a.key < b.key ? -1 : 1));
}
