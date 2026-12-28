import { randomUUID } from "node:crypto";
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

    expect((await create()).json()).toEqual({ id, name: "Strahd", liveEncounterId: null });
    expect((await create()).statusCode).toBe(409);
  });

  it("can't be added to by anyone else", async () => {
    const { campaignId } = (await addEncounter(dm, {})).json();

    expect((await addEncounter(player, { campaignId })).statusCode).toBe(404);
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
