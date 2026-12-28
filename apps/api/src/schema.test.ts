import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { withTransaction } from "./db";
import { createTestPool, emptyTables } from "./test/testDatabase";

const pool = createTestPool();
const encounterId = randomUUID();
const ownerId = randomUUID();
const campaignId = randomUUID();

const addCombatant = (id: string, { hp = 7, maxHp = 7, characterId = null as string | null } = {}) =>
  pool.query(
    `INSERT INTO combatants
       (encounter_id, id, character_id, name, kind, initiative, initiative_bonus, ac, hp, max_hp, temp_hp)
     VALUES ($1, $2, $3, 'Goblin', 'npc', 10, 2, 15, $4, $5, 0)`,
    [encounterId, id, characterId, hp, maxHp]
  );

const addCondition = (position: number, name: string, custom: boolean, level: number | null = null) =>
  pool.query(
    `INSERT INTO combatant_conditions (encounter_id, combatant_id, position, name, custom, level)
     VALUES ($1, 'goblin', $2, $3, $4, $5)`,
    [encounterId, position, name, custom, level]
  );

beforeEach(async () => {
  await emptyTables(pool);
  await pool.query("INSERT INTO users (id, username, password_hash) VALUES ($1, 'dm', 'x')", [ownerId]);
  await pool.query("INSERT INTO campaigns (id, name, owner_id) VALUES ($1, 'Strahd', $2)", [
    campaignId,
    ownerId,
  ]);
  await pool.query("INSERT INTO encounters (id, name, campaign_id) VALUES ($1, 'Ambush', $2)", [
    encounterId,
    campaignId,
  ]);
});

afterAll(() => pool.end());

describe("database constraints", () => {
  it("keeps HP between 0 and max HP", async () => {
    await expect(addCombatant("goblin", { hp: 8 })).rejects.toThrow(/hp_in_range/);
    await expect(addCombatant("goblin", { hp: -1 })).rejects.toThrow(/hp_in_range/);
  });

  it("only allows an active combatant during combat, and only one in the encounter", async () => {
    await expect(pool.query("UPDATE encounters SET round = 1")).rejects.toThrow(
      /active_only_in_combat/
    );
    await expect(
      pool.query("UPDATE encounters SET round = 1, active_combatant_id = 'nobody'")
    ).rejects.toThrow(/active_combatant_exists/);
  });

  it("lets the encounter point at a combatant added later in the same transaction", async () => {
    await withTransaction(pool, async (client) => {
      await client.query("UPDATE encounters SET round = 1, active_combatant_id = 'goblin'");
      await client.query(
        `INSERT INTO combatants VALUES ($1, 'goblin', NULL, 'Goblin', 'npc', 10, 2, 15, 7, 7, 0)`,
        [encounterId]
      );
    });

    const { rows } = await pool.query("SELECT active_combatant_id FROM encounters");
    expect(rows[0].active_combatant_id).toBe("goblin");
  });

  it("only allows a level on Exhaustion, and treats names ignoring capitals as equal", async () => {
    await addCombatant("goblin");

    await expect(addCondition(0, "Prone", false, 2)).rejects.toThrow(/level_only_for_exhaustion/);
    await expect(addCondition(0, "Exhaustion", false)).rejects.toThrow(/level_only_for_exhaustion/);
    await addCondition(0, "Bless", true);
    await expect(addCondition(1, "bless", true)).rejects.toThrow(/combatant_conditions_name/);
  });

  it("keeps the combatant but clears its link when a character is deleted", async () => {
    const characterId = randomUUID();
    await pool.query(
      `INSERT INTO characters (id, name, ac, max_hp, initiative_bonus, owner_id, campaign_id)
       VALUES ($1, 'Pip', 15, 27, 4, $2, $3)`,
      [characterId, ownerId, campaignId]
    );
    await addCombatant("pip", { characterId });
    await pool.query("DELETE FROM characters");

    const { rows } = await pool.query("SELECT id, character_id FROM combatants");
    expect(rows).toEqual([{ id: "pip", character_id: null }]);
  });

  it("only lets a campaign's own encounter be live, and clears it when that's deleted", async () => {
    const setLive = "UPDATE campaigns SET live_encounter_id = $1 WHERE id = $2";
    const other = randomUUID();
    await pool.query("INSERT INTO campaigns (id, name, owner_id) VALUES ($1, 'Other', $2)", [
      other,
      ownerId,
    ]);
    await expect(pool.query(setLive, [encounterId, other])).rejects.toThrow(
      /live_encounter_in_campaign/
    );

    await pool.query(setLive, [encounterId, campaignId]);
    await pool.query("DELETE FROM encounters");
    const { rows } = await pool.query("SELECT live_encounter_id FROM campaigns WHERE id = $1", [
      campaignId,
    ]);
    expect(rows).toEqual([{ live_encounter_id: null }]);
  });

  it("deletes an encounter's combatants and conditions with it, even mid-combat", async () => {
    await addCombatant("goblin");
    await addCondition(0, "Prone", false);
    await pool.query("UPDATE encounters SET round = 1, active_combatant_id = 'goblin'");
    await pool.query("DELETE FROM encounters");

    const { rows } = await pool.query(
      "SELECT (SELECT count(*) FROM combatants) + (SELECT count(*) FROM combatant_conditions) AS left_over"
    );
    expect(Number(rows[0].left_over)).toBe(0);
  });
});
