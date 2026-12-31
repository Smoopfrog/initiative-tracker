import { randomUUID } from "node:crypto";
import { defaultCampaignSettings } from "@initiative/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../app";
import { createTestPool, emptyTables } from "../test/testDatabase";
import { signUpTestUser, type TestUser } from "../test/testUser";

const pool = createTestPool();
const app = buildApp({ pool });
let dm: TestUser;
let player: TestUser;

const campaignsOf = async (user: TestUser) => (await user.inject("/campaigns")).json();
const addEncounter = (user: TestUser, body: object) =>
  user.inject({ method: "POST", url: "/encounters", body: { name: "Ambush", ...body } });
const clearIt = { actionId: randomUUID(), action: { type: "clearEncounter" } };

beforeEach(async () => {
  await emptyTables(pool);
  dm = await signUpTestUser(app, "dungeon-master");
  player = await signUpTestUser(app, "player");
});

afterAll(async () => {
  await app.close();
  await pool.end();
});

describe("campaigns", () => {
  it("are made with the first encounter, which goes live", async () => {
    const encounter = (await addEncounter(dm, {})).json();

    expect(await campaignsOf(dm)).toEqual({
      campaigns: [
        {
          id: encounter.campaignId,
          name: "dungeon-master's campaign",
          liveEncounterId: encounter.id,
          settings: defaultCampaignSettings,
        },
      ],
      joined: [],
    });
  });

  it("are made only once when two first encounters arrive together", async () => {
    const responses = await Promise.all(Array.from({ length: 5 }, () => addEncounter(dm, {})));

    expect(responses.map((r) => r.statusCode)).toEqual([201, 201, 201, 201, 201]);
    expect((await campaignsOf(dm)).campaigns).toHaveLength(1);
  });

  it("can be made by hand, but not twice with one id", async () => {
    const id = randomUUID();
    const create = () =>
      dm.inject({ method: "POST", url: "/campaigns", body: { id, name: "Strahd" } });

    expect((await create()).json()).toEqual({ id, name: "Strahd", liveEncounterId: expect.any(String) });
    expect((await create()).statusCode).toBe(409);
    expect((await dm.inject("/encounters")).json().encounters).toMatchObject([
      { campaignId: id, name: "First encounter", isLive: true },
    ]);
  });

  it("have settings, which only their DM can change", async () => {
    const { campaignId } = (await addEncounter(dm, {})).json();
    const change = (user: TestUser, body: object) =>
      user.inject({ method: "PATCH", url: `/campaigns/${campaignId}`, body });

    expect((await change(player, { settings: { partyHp: false } })).statusCode).toBe(404);
    expect((await change(dm, {})).statusCode).toBe(400);
    expect((await change(dm, { settings: { partyHp: "no" } })).statusCode).toBe(400);
    expect((await change(dm, { settings: { partyHp: false } })).statusCode).toBe(204);
    expect((await change(dm, { settings: { monsterHealthBars: true } })).statusCode).toBe(204);
    expect((await campaignsOf(dm)).campaigns).toMatchObject([
      {
        name: "dungeon-master's campaign",
        settings: { ...defaultCampaignSettings, partyHp: false, monsterHealthBars: true },
      },
    ]);
  });

  it("can be renamed and deleted, but only by their DM", async () => {
    const { campaignId, id } = (await addEncounter(dm, {})).json();
    const rename = (user: TestUser) =>
      user.inject({ method: "PATCH", url: `/campaigns/${campaignId}`, body: { name: "Strahd" } });
    const remove = (user: TestUser) =>
      user.inject({ method: "DELETE", url: `/campaigns/${campaignId}` });

    expect((await rename(player)).statusCode).toBe(404);
    expect((await remove(player)).statusCode).toBe(404);
    expect((await rename(dm)).statusCode).toBe(204);
    expect((await campaignsOf(dm)).campaigns).toMatchObject([{ name: "Strahd" }]);
    expect((await remove(dm)).statusCode).toBe(204);
    expect((await campaignsOf(dm)).campaigns).toEqual([]);
    expect((await dm.inject(`/encounters/${id}`)).statusCode).toBe(404);
  });

  it("can't be added to by anyone else", async () => {
    const { campaignId } = (await addEncounter(dm, {})).json();

    expect((await addEncounter(player, { campaignId })).statusCode).toBe(404);
  });
});

describe("a campaign's party", () => {
  const makeCampaign = async (name: string) =>
    (await dm.inject({ method: "POST", url: "/campaigns", body: { name } })).json();
  const save = async (name: string, kind: "pc" | "npc", campaignId: string) =>
    (
      await dm.inject({
        method: "POST",
        url: "/characters",
        body: { name, kind, campaignId, ac: 15, maxHp: 20 },
      })
    ).json();
  const namesIn = async (campaignId: string) =>
    (await dm.inject(`/characters?campaignId=${campaignId}`))
      .json()
      .characters.map((c: { name: string }) => c.name);

  it("is separate from other campaigns' parties, while NPCs are shared", async () => {
    const [a, b] = [await makeCampaign("A"), await makeCampaign("B")];
    const pip = await save("Pip", "pc", a.id);
    await save("Lyra", "pc", b.id);
    await save("Goblin", "npc", a.id);

    expect(await namesIn(a.id)).toEqual(["Goblin", "Pip"]);
    expect(await namesIn(b.id)).toEqual(["Goblin", "Lyra"]);
    expect((await dm.inject(`/campaigns/${b.id}/characters`)).json().characters).toMatchObject([
      { name: "Lyra" },
    ]);

    const addPip = (encounterId: string) =>
      dm.inject({
        method: "POST",
        url: `/encounters/${encounterId}/actions`,
        body: {
          actionId: randomUUID(),
          action: { type: "addCombatant", combatant: { id: "p", name: "Pip", characterId: pip.id } },
        },
      });
    expect((await addPip(b.liveEncounterId)).statusCode).toBe(409);
    expect((await addPip(a.liveEncounterId)).statusCode).toBe(200);
  });

  it("is deleted with the campaign, but the NPCs stay", async () => {
    const [a, b] = [await makeCampaign("A"), await makeCampaign("B")];
    await save("Pip", "pc", a.id);
    await save("Goblin", "npc", a.id);
    await dm.inject({ method: "DELETE", url: `/campaigns/${a.id}` });

    expect((await dm.inject("/characters")).json().characters).toMatchObject([{ name: "Goblin" }]);
    expect((await campaignsOf(dm)).campaigns).toMatchObject([{ id: b.id }]);
  });

  it("can't be added to by anyone else", async () => {
    const { id } = await makeCampaign("A");
    const response = await player.inject({
      method: "POST",
      url: "/characters",
      body: { name: "Spy", campaignId: id, ac: 10, maxHp: 10 },
    });

    expect(response.statusCode).toBe(404);
  });
});

describe("a campaign with several encounters", () => {
  it("shows players only the live one, with one code and one pick", async () => {
    const live = (await addEncounter(dm, {})).json();
    const { campaignId } = live;
    const secret = (await addEncounter(dm, { name: "Dragon ambush", campaignId })).json();
    const { joinCode } = (
      await dm.inject({ method: "POST", url: `/campaigns/${campaignId}/join-code` })
    ).json();
    const joined = await player.inject({ method: "POST", url: "/join", body: { code: joinCode } });

    expect(joined.json()).toMatchObject({ id: campaignId, liveEncounterId: live.id });
    expect((await campaignsOf(player)).joined).toEqual([
      {
        id: campaignId,
        name: "dungeon-master's campaign",
        dm: "dungeon-master",
        liveEncounterId: live.id,
      },
    ]);
    expect((await player.inject("/encounters")).body).not.toContain("Dragon ambush");
    expect((await player.inject(`/encounters/${live.id}`)).statusCode).toBe(200);
    expect((await player.inject(`/encounters/${secret.id}`)).statusCode).toBe(404);
    expect(
      (
        await player.inject({
          method: "POST",
          url: `/encounters/${secret.id}/actions`,
          body: clearIt,
        })
      ).statusCode
    ).toBe(404);
    expect((await dm.inject(`/encounters/${secret.id}`)).statusCode).toBe(200);
  });

  it("switches players to another encounter, and hides the one they had", async () => {
    const first = (await addEncounter(dm, {})).json();
    const second = (await addEncounter(dm, { campaignId: first.campaignId })).json();
    const code = await dm.inject({ method: "POST", url: `/campaigns/${first.campaignId}/join-code` });
    await player.inject({ method: "POST", url: "/join", body: { code: code.json().joinCode } });
    expect([first.isLive, second.isLive]).toEqual([true, false]);

    const response = await dm.inject({ method: "POST", url: `/encounters/${second.id}/go-live` });

    expect(response.statusCode).toBe(204);
    expect((await dm.inject(`/encounters/${second.id}`)).json().isLive).toBe(true);
    expect((await dm.inject(`/encounters/${first.id}`)).json().isLive).toBe(false);
    expect((await player.inject(`/encounters/${second.id}`)).statusCode).toBe(200);
    expect((await player.inject(`/encounters/${first.id}`)).statusCode).toBe(404);
    // Knowing the id doesn't let a player run the show.
    for (const [method, url, body] of [
      ["POST", `/encounters/${second.id}/go-live`, undefined],
      ["PATCH", `/encounters/${second.id}`, { name: "Party time" }],
      ["DELETE", `/encounters/${second.id}`, undefined],
    ] as const) {
      expect((await player.inject({ method, url, body })).statusCode).toBe(404);
    }
  });

  it("only deletes an encounter players can't see", async () => {
    const live = (await addEncounter(dm, {})).json();
    const hidden = (await addEncounter(dm, { campaignId: live.campaignId })).json();
    const remove = async (id: string) =>
      (await dm.inject({ method: "DELETE", url: `/encounters/${id}` })).statusCode;

    expect(await remove(live.id)).toBe(409);
    expect(await remove(hidden.id)).toBe(204);
    expect((await dm.inject("/encounters")).json().encounters).toMatchObject([
      { id: live.id, isLive: true },
    ]);
  });

  it("never deletes an encounter that goes live at the same moment", async () => {
    const { campaignId } = (await addEncounter(dm, {})).json();

    for (let round = 0; round < 20; round += 1) {
      const { id } = (await addEncounter(dm, { campaignId })).json();
      const [goLive, remove] = await Promise.all([
        dm.inject({ method: "POST", url: `/encounters/${id}/go-live` }),
        dm.inject({ method: "DELETE", url: `/encounters/${id}` }),
      ]);

      expect([
        [204, 409],
        [404, 204],
      ]).toContainEqual([goLive.statusCode, remove.statusCode]);
    }
  });
});
