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

  it("doesn't put a hidden encounter live when the live one is deleted", async () => {
    const live = (await addEncounter(dm, {})).json();
    await addEncounter(dm, { campaignId: live.campaignId });
    await dm.inject({ method: "DELETE", url: `/encounters/${live.id}` });
    await addEncounter(dm, { campaignId: live.campaignId });

    expect((await campaignsOf(dm)).campaigns[0].liveEncounterId).toBeNull();
  });
});
