import { randomUUID } from "node:crypto";
import type { CampaignSettings, EncounterAction } from "@initiative/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../app";
import { createTestPool, emptyTables } from "../test/testDatabase";
import { signUpTestUser, type TestUser } from "../test/testUser";

const pool = createTestPool();
const app = buildApp({ pool });
const id = randomUUID();
const campaignId = randomUUID();
const pipId = randomUUID();
const lyraId = randomUUID();
let dm: TestUser;
let player: TestUser;
let friend: TestUser;
let stranger: TestUser;

const act = (user: TestUser, action: EncounterAction) =>
  user.inject({
    method: "POST",
    url: `/encounters/${id}/actions`,
    body: { actionId: randomUUID(), action },
  });
const open = async (user: TestUser) => (await user.inject(`/encounters/${id}`)).json();
const pick = (user: TestUser, characterId: string | null) =>
  user.inject({ method: "PUT", url: `/campaigns/${campaignId}/my-character`, body: { characterId } });
const characters = async (user: TestUser) =>
  (await user.inject(`/campaigns/${campaignId}/characters`)).json().characters;
const damage = (target: string): EncounterAction => ({
  type: "applyDamage",
  id: target,
  amount: 5,
});

beforeEach(async () => {
  await emptyTables(pool);
  dm = await signUpTestUser(app, "dungeon-master");
  player = await signUpTestUser(app, "player");
  friend = await signUpTestUser(app, "friend");
  stranger = await signUpTestUser(app, "stranger");
  await dm.inject({ method: "POST", url: "/campaigns", body: { id: campaignId, name: "Strahd" } });
  await dm.inject({ method: "POST", url: "/encounters", body: { id, campaignId, name: "Ambush" } });
  await dm.inject({ method: "POST", url: `/encounters/${id}/go-live` });

  for (const [characterId, name] of [
    [pipId, "Pip"],
    [lyraId, "Lyra"],
  ]) {
    await dm.inject({
      method: "POST",
      url: "/characters",
      body: { id: characterId, name, ac: 15, maxHp: 27 },
    });
    await act(dm, {
      type: "addCombatant",
      combatant: { id: name.toLowerCase(), characterId, name, kind: "pc", initiative: 10, maxHp: 27 },
    });
  }

  await act(dm, { type: "addCombatant", combatant: { id: "ogre", name: "Ogre", ac: 11, maxHp: 59 } });
  const code = await dm.inject({ method: "POST", url: `/campaigns/${campaignId}/join-code` });

  for (const user of [player, friend]) {
    await user.inject({ method: "POST", url: "/join", body: { code: code.json().joinCode } });
  }
});

afterAll(async () => {
  await app.close();
  await pool.end();
});

describe("a player's view", () => {
  it("lists the encounters they joined apart from their own", async () => {
    expect((await player.inject("/encounters")).json()).toEqual({
      encounters: [],
      joined: [{ id, campaignId, name: "Ambush", dm: "dungeon-master" }],
    });
    expect((await dm.inject("/encounters")).json()).toMatchObject({
      encounters: expect.arrayContaining([expect.objectContaining({ id, isLive: true })]),
      joined: [],
    });
  });

  it("never includes a monster's numbers, when opening it or after a change", async () => {
    await pick(player, pipId);
    const opened = await player.inject(`/encounters/${id}`);
    const changed = await act(player, damage("pip"));

    for (const response of [opened, changed]) {
      expect(response.json()).toMatchObject({ role: "player", characterId: pipId });
      const ogre = response.json().state.combatants.find((c: { id: string }) => c.id === "ogre");
      expect(Object.keys(ogre).toSorted()).toEqual(
        ["conditions", "hidden", "hpStatus", "id", "initiative", "kind", "name"]
      );
    }

    expect((await open(dm)).state.combatants).toContainEqual(
      expect.objectContaining({ id: "ogre", ac: 11, hp: 59 })
    );
  });
});

describe("picking a character", () => {
  it("shows who plays whom, to players and to the DM", async () => {
    expect((await pick(player, pipId)).statusCode).toBe(204);

    const expected = [
      { id: lyraId, name: "Lyra", player: null },
      { id: pipId, name: "Pip", player: "player" },
    ];
    expect(await characters(friend)).toEqual(expected);
    expect(await characters(dm)).toEqual(expected);
    expect((await dm.inject(`/campaigns/${campaignId}/sharing`)).json().members).toMatchObject([
      { username: "player", characterId: pipId },
      { username: "friend", characterId: null },
    ]);
  });

  it("gives a character to one player, even when two pick it at once", async () => {
    const responses = await Promise.all([pick(player, pipId), pick(friend, pipId)]);
    expect(responses.map((r) => r.statusCode).toSorted()).toEqual([204, 409]);
  });

  it("can be changed or given up, which frees the character", async () => {
    await pick(player, pipId);
    await pick(player, lyraId);
    expect((await pick(friend, pipId)).statusCode).toBe(204);
    await pick(player, null);
    expect((await pick(friend, lyraId)).statusCode).toBe(204);
  });

  it("works for someone the DM saved to the party after adding them to the fight", async () => {
    const miraId = randomUUID();
    await act(dm, {
      type: "addCombatant",
      combatant: { id: "mira", name: "Mira", kind: "pc", maxHp: 30 },
    });
    await dm.inject({
      method: "POST",
      url: "/characters",
      body: { id: miraId, campaignId, name: "Mira", ac: 10, maxHp: 30 },
    });
    await act(dm, { type: "updateCombatant", id: "mira", changes: { characterId: miraId } });

    expect((await pick(player, miraId)).statusCode).toBe(204);
    expect((await act(player, damage("mira"))).statusCode).toBe(200);
    expect((await open(dm)).state.combatants).toContainEqual(
      expect.objectContaining({ id: "mira", characterId: miraId, hp: 25 })
    );
  });

  it("refuses characters from someone else's party", async () => {
    const theirs = randomUUID();
    await player.inject({
      method: "POST",
      url: "/characters",
      body: { id: theirs, name: "Mine", ac: 30, maxHp: 999 },
    });

    expect((await pick(player, theirs)).statusCode).toBe(404);
    expect((await pick(player, randomUUID())).statusCode).toBe(404);
  });

  it("is only for players", async () => {
    expect((await pick(dm, pipId)).statusCode).toBe(409);
    expect((await pick(stranger, pipId)).statusCode).toBe(404);
    expect((await stranger.inject(`/campaigns/${campaignId}/characters`)).statusCode).toBe(404);
  });

  it("never offers or allows the DM's saved NPCs", async () => {
    const goblinId = randomUUID();
    await dm.inject({
      method: "POST",
      url: "/characters",
      body: { id: goblinId, kind: "npc", name: "Secret villain", ac: 15, maxHp: 7 },
    });

    expect(JSON.stringify(await characters(player))).not.toContain("Secret villain");
    expect((await pick(player, goblinId)).statusCode).toBe(404);
  });

  it("isn't possible for a character the DM has as an NPC in the fight", async () => {
    await act(dm, { type: "updateCombatant", id: "pip", changes: { kind: "npc" } });

    expect(await characters(player)).toEqual([{ id: lyraId, name: "Lyra", player: null }]);
    expect((await pick(player, pipId)).statusCode).toBe(404);
  });

  it("is suspended while the DM has their character as an NPC, and comes back after", async () => {
    await pick(player, pipId);
    await act(dm, { type: "updateCombatant", id: "pip", changes: { kind: "npc" } });

    const { characterId, state } = await open(player);
    expect(characterId).toBeNull();
    expect(state.combatants.find((c: { id: string }) => c.id === "pip")).not.toHaveProperty("hp");
    expect((await act(player, damage("pip"))).statusCode).toBe(403);
    expect((await dm.inject(`/campaigns/${campaignId}/sharing`)).json().members[0].characterId).toBeNull();

    await act(dm, { type: "updateCombatant", id: "pip", changes: { kind: "pc" } });

    expect((await open(player)).characterId).toBe(pipId);
    expect((await act(player, damage("pip"))).statusCode).toBe(200);
  });

  it("is cleared when the DM deletes the character", async () => {
    await pick(player, pipId);
    await dm.inject({ method: "DELETE", url: `/characters/${pipId}` });

    expect((await open(player)).characterId).toBeNull();
    expect((await act(player, damage("pip"))).statusCode).toBe(403);
  });
});

describe("what a player can change", () => {
  it("is their own character's HP and conditions, which the DM sees", async () => {
    await pick(player, pipId);

    expect((await act(player, damage("pip"))).statusCode).toBe(200);
    expect(
      (await act(player, { type: "addCondition", id: "pip", condition: { name: "Prone" } })).statusCode
    ).toBe(200);
    expect((await open(dm)).state.combatants).toContainEqual(
      expect.objectContaining({ id: "pip", hp: 22, conditions: [{ name: "Prone" }] })
    );
  });

  it("is their own initiative, which moves them in the turn order", async () => {
    await pick(player, pipId);
    const response = await act(player, { type: "setInitiatives", initiatives: { pip: 21 } });

    expect(response.statusCode).toBe(200);
    expect((await open(dm)).state.combatants[0]).toMatchObject({ id: "pip", initiative: 21 });
  });

  it("is their own character's stats, in the fight and in the DM's library", async () => {
    await pick(player, pipId);
    const changes = { name: "Pippa", ac: 16, maxHp: 30 };
    const response = await act(player, { type: "updateCombatant", id: "pip", changes });

    expect(response.statusCode).toBe(200);
    expect((await open(dm)).state.combatants).toContainEqual(
      expect.objectContaining({ id: "pip", ...changes })
    );
    const library = (await dm.inject("/characters")).json().characters;
    expect(library).toContainEqual(expect.objectContaining({ id: pipId, ...changes, initiativeBonus: 0 }));
    expect(library).toContainEqual(expect.objectContaining({ id: lyraId, name: "Lyra", ac: 15 }));
  });

  it("isn't shared with the DM, whose edits in a fight stay in it", async () => {
    await act(dm, { type: "updateCombatant", id: "pip", changes: { ac: 20 } });

    expect((await dm.inject("/characters")).json().characters).toContainEqual(
      expect.objectContaining({ id: pipId, ac: 15 })
    );
  });

  it.each<[string, EncounterAction]>([
    ["another player's character", damage("lyra")],
    ["anyone else's initiative", { type: "setInitiatives", initiatives: { pip: 21, ogre: 1 } }],
    ["a monster", damage("ogre")],
    ["whose turn it is", { type: "nextTurn" }],
    ["starting combat", { type: "startCombat" }],
    ["another character's stats", { type: "updateCombatant", id: "lyra", changes: { ac: 30 } }],
    ["their character into an NPC", { type: "updateCombatant", id: "pip", changes: { kind: "npc" } }],
    ["who their character is", { type: "updateCombatant", id: "pip", changes: { characterId: lyraId } }],
    ["who is in the fight", { type: "clearEncounter" }],
  ])("isn't %s", async (_, action) => {
    await pick(player, pipId);
    const before = await open(dm);

    expect((await act(player, action)).statusCode).toBe(403);
    expect(await open(dm)).toEqual(before);
  });

  it("is nothing before they pick a character, or after they're removed", async () => {
    expect((await act(player, damage("pip"))).statusCode).toBe(403);

    await pick(player, pipId);
    const { user } = (await player.inject("/auth/me")).json();
    await dm.inject({ method: "DELETE", url: `/campaigns/${campaignId}/members/${user.id}` });

    expect((await act(player, damage("pip"))).statusCode).toBe(404);
    expect((await player.inject(`/encounters/${id}`)).statusCode).toBe(404);
  });

  it("doesn't include deleting the encounter", async () => {
    const response = await player.inject({ method: "DELETE", url: `/encounters/${id}` });
    expect(response.statusCode).toBe(404);
  });
});

describe("campaign settings", () => {
  const set = (settings: Partial<CampaignSettings>) =>
    dm.inject({ method: "PATCH", url: `/campaigns/${campaignId}`, body: { settings } });
  const see = async (user: TestUser, target: string) =>
    (await open(user)).state.combatants.find((c: { id: string }) => c.id === target);

  it("decide what players see, but not what the DM sees", async () => {
    await pick(player, pipId);
    await act(dm, { type: "addCondition", id: "ogre", condition: { name: "Prone" } });
    await set({ monsterHealthBars: true, monsterConditions: false, partyHp: false });

    expect(await see(player, "ogre")).toMatchObject({ hpPercent: 100, conditions: [] });
    expect(await see(player, "ogre")).not.toHaveProperty("hp");
    expect(await see(player, "lyra")).not.toHaveProperty("hp");
    expect(await see(player, "pip")).toMatchObject({ hp: 27 });
    expect(await see(dm, "ogre")).toMatchObject({ hp: 59, conditions: [{ name: "Prone" }] });
    expect(await see(dm, "lyra")).toMatchObject({ hp: 27 });
  });

  it("can stop players editing stats", async () => {
    await pick(player, pipId);
    await set({ playersEditStats: false });
    const edit: EncounterAction = { type: "updateCombatant", id: "pip", changes: { ac: 16 } };

    expect((await open(player)).canEditStats).toBe(false);
    expect((await act(player, edit)).statusCode).toBe(403);
    expect((await act(player, damage("pip"))).statusCode).toBe(200);
    expect((await act(dm, edit)).statusCode).toBe(200);
  });

  it("can give downed monsters a turn", async () => {
    await act(dm, { type: "applyDamage", id: "ogre", amount: 100 });
    await act(dm, { type: "startCombat" });
    await set({ skipDownedMonsters: false });
    await act(dm, { type: "nextTurn" });
    const response = await act(dm, { type: "nextTurn" });

    expect(response.json().state.activeCombatantId).toBe("ogre");
  });
});

describe("a player's own character", () => {
  const mira = { id: randomUUID(), name: "Mira", ac: 14, maxHp: 30, initiativeBonus: 2 };
  const save = (user: TestUser, { id: characterId, ...body } = mira) =>
    user.inject({ method: "PUT", url: `/my-characters/${characterId}`, body });
  const mine = async (user: TestUser) => (await user.inject("/my-characters")).json().characters;
  const library = async (query = `?campaignId=${campaignId}`) =>
    (await dm.inject(`/characters${query}`)).json().characters;
  const joinFight = (user: TestUser) =>
    user.inject({ method: "POST", url: `/campaigns/${campaignId}/my-character/join-fight` });
  const inFight = async (user = dm, encounterId = id) =>
    (await user.inject(`/encounters/${encounterId}`))
      .json()
      .state.combatants.filter((c: { characterId?: string }) => c.characterId === mira.id);
  const lockCharacters = () =>
    dm.inject({
      method: "PATCH",
      url: `/campaigns/${campaignId}`,
      body: { settings: { playersEditStats: false } },
    });

  /** A second DM's campaign, with a live fight the player has joined. */
  const joinSecondCampaign = async () => {
    const second = { campaignId: randomUUID(), id: randomUUID() };
    await stranger.inject({
      method: "POST",
      url: "/campaigns",
      body: { id: second.campaignId, name: "Phandelver" },
    });
    await stranger.inject({
      method: "POST",
      url: "/encounters",
      body: { ...second, name: "Goblins" },
    });
    await stranger.inject({ method: "POST", url: `/encounters/${second.id}/go-live` });
    const code = await stranger.inject({
      method: "POST",
      url: `/campaigns/${second.campaignId}/join-code`,
    });
    await player.inject({ method: "POST", url: "/join", body: { code: code.json().joinCode } });
    return second;
  };

  it("exists outside any campaign, and only for them", async () => {
    expect((await save(player)).statusCode).toBe(200);

    expect(await mine(player)).toEqual([{ ...mira, kind: "pc", campaigns: [] }]);
    expect(await mine(friend)).toEqual([]);
    expect(await library("")).toHaveLength(2);
    expect(await characters(friend)).toHaveLength(2);
    expect((await pick(friend, mira.id)).statusCode).toBe(404);
  });

  it("is saved once however often the app tries, and never over someone else's", async () => {
    await save(player);
    expect((await save(player, { ...mira, ac: 16 })).json().ac).toBe(16);
    expect(await mine(player)).toHaveLength(1);
    expect((await save(friend)).statusCode).toBe(409);
    // Someone in the DM's party isn't the DM's own character to play.
    expect((await save(dm, { ...mira, id: pipId })).statusCode).toBe(409);
    expect((await save(player, { ...mira, maxHp: 0 })).statusCode).toBe(400);
  });

  it("joins the fight when picked, and the DM sees whose it is", async () => {
    await save(player);
    expect((await pick(player, mira.id)).statusCode).toBe(204);

    const [combatant] = await inFight();
    expect(combatant).toMatchObject({ name: "Mira", kind: "pc", ac: 14, hp: 30, maxHp: 30 });
    expect((await act(player, damage(combatant.id))).statusCode).toBe(200);
    expect(await library()).toContainEqual({ ...mira, kind: "pc", player: "player" });
    expect((await dm.inject(`/campaigns/${campaignId}/sharing`)).json().members).toContainEqual(
      expect.objectContaining({ characterId: mira.id, characterName: "Mira" })
    );
  });

  it("can be in two campaigns, with its own HP in each", async () => {
    const second = await joinSecondCampaign();
    await save(player);
    await pick(player, mira.id);
    const response = await player.inject({
      method: "PUT",
      url: `/campaigns/${second.campaignId}/my-character`,
      body: { characterId: mira.id },
    });
    expect(response.statusCode).toBe(204);

    const [combatant] = await inFight();
    await act(player, damage(combatant.id));

    expect((await inFight(player))[0].hp).toBe(25);
    expect((await inFight(player, second.id))[0].hp).toBe(30);
    expect((await mine(player))[0].campaigns).toEqual(["Phandelver", "Strahd"]);
  });

  it("keeps a level up from a fight, for every campaign", async () => {
    await save(player);
    await pick(player, mira.id);
    const [combatant] = await inFight();
    await act(player, { type: "updateCombatant", id: combatant.id, changes: { maxHp: 38 } });

    expect((await mine(player))[0].maxHp).toBe(38);
  });

  it("can't be changed or deleted by the DM", async () => {
    await save(player);
    await pick(player, mira.id);
    const url = `/characters/${mira.id}`;

    expect((await dm.inject({ method: "PATCH", url, body: { ac: 1 } })).statusCode).toBe(404);
    expect((await dm.inject({ method: "DELETE", url })).statusCode).toBe(404);
    // In the fight, the DM is still in charge.
    const [combatant] = await inFight();
    await act(dm, { type: "updateCombatant", id: combatant.id, changes: { ac: 12 } });
    expect((await inFight())[0].ac).toBe(12);
    expect((await mine(player))[0].ac).toBe(14);
  });

  it("can be added to a fight by the DM, but only while its player is in the campaign", async () => {
    const add = () =>
      act(dm, {
        type: "addCombatant",
        combatant: { id: randomUUID(), characterId: mira.id, name: "Mira", kind: "pc" },
      });
    await save(player);
    expect((await add()).statusCode).toBe(409);

    await pick(player, mira.id);
    await act(dm, { type: "clearEncounter" });
    expect((await add()).statusCode).toBe(200);
  });

  it("outlives the campaign and leaving it", async () => {
    await save(player);
    await pick(player, mira.id);
    await dm.inject({ method: "DELETE", url: `/campaigns/${campaignId}` });

    expect(await mine(player)).toEqual([{ ...mira, kind: "pc", campaigns: [] }]);
  });

  it("can join a later fight, once", async () => {
    await save(player);
    await pick(player, mira.id);
    await act(dm, { type: "clearEncounter" });

    expect((await joinFight(friend)).statusCode).toBe(409); // hasn't picked anyone
    const responses = await Promise.all([joinFight(player), joinFight(player)]);
    expect(responses.map((response) => response.statusCode)).toEqual([204, 204]);
    expect(await inFight()).toHaveLength(1);
  });

  it("can't be brought in when the DM manages the characters", async () => {
    await save(player);
    await pick(friend, lyraId);
    await lockCharacters();

    expect((await pick(player, mira.id)).statusCode).toBe(403);
    expect((await joinFight(friend)).statusCode).toBe(403);
    expect(await inFight()).toHaveLength(0);
    // The DM's own are still there to pick.
    expect((await pick(player, pipId)).statusCode).toBe(204);
  });
});
