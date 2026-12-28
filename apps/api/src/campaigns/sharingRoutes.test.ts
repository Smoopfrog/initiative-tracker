import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../app";
import { createTestPool, emptyTables } from "../test/testDatabase";
import { signUpTestUser, type TestUser } from "../test/testUser";
import type { Sharing } from "./sharingRepository";

const pool = createTestPool();
const app = buildApp({ pool });
const id = randomUUID();
let dm: TestUser;
let pip: TestUser;
let lyra: TestUser;

const makeCode = async (): Promise<string> =>
  (await dm.inject({ method: "POST", url: `/campaigns/${id}/join-code` })).json().joinCode;
const join = (user: TestUser, code: string) =>
  user.inject({ method: "POST", url: "/join", body: { code } });
const sharing = async (): Promise<Sharing> =>
  (await dm.inject(`/campaigns/${id}/sharing`)).json();
const usernames = async () => (await sharing()).members.map((m) => m.username);
const remove = (user: TestUser, userId: string) =>
  user.inject({ method: "DELETE", url: `/campaigns/${id}/members/${userId}` });
const idOf = async (user: TestUser): Promise<string> => (await user.inject("/auth/me")).json().user.id;

beforeEach(async () => {
  await emptyTables(pool);
  dm = await signUpTestUser(app, "dungeon-master");
  pip = await signUpTestUser(app, "pip");
  lyra = await signUpTestUser(app, "lyra");
  await dm.inject({ method: "POST", url: "/campaigns", body: { id, name: "Curse of Strahd" } });
});

afterAll(async () => {
  await app.close();
  await pool.end();
});

describe("joining", () => {
  it("isn't shared until the DM makes a code", async () => {
    expect(await sharing()).toEqual({ joinCode: null, members: [] });
  });

  it("lets players in with the code, and shows the DM who joined", async () => {
    const code = await makeCode();
    const response = await join(pip, code);
    await join(lyra, code);

    expect(response.json()).toEqual({ id, name: "Curse of Strahd", dm: "dungeon-master", liveEncounterId: expect.any(String) });
    expect(await sharing()).toMatchObject({
      joinCode: code,
      members: [{ username: "pip" }, { username: "lyra" }],
    });
  });

  it("accepts the code in small letters, with spaces or dashes", async () => {
    const code = (await makeCode()).toLowerCase();

    expect((await join(pip, ` ${code.slice(0, 4)}-${code.slice(4)} `)).statusCode).toBe(200);
  });

  it("changes nothing when someone joins twice", async () => {
    const code = await makeCode();
    await join(pip, code);

    expect((await join(pip, code)).statusCode).toBe(200);
    expect(await usernames()).toEqual(["pip"]);
  });

  it("refuses a wrong code, a malformed one, and the DM's own", async () => {
    const code = await makeCode();

    expect((await join(pip, "AAAAAAAA")).statusCode).toBe(404);
    expect((await join(pip, "nope")).statusCode).toBe(400);
    expect((await join(dm, code)).statusCode).toBe(409);
    expect(await usernames()).toEqual([]);
  });

  it("stops the old code working after a reset, but keeps who joined", async () => {
    const oldCode = await makeCode();
    await join(pip, oldCode);
    const newCode = await makeCode();

    expect((await join(lyra, oldCode)).statusCode).toBe(404);
    expect((await join(lyra, newCode)).statusCode).toBe(200);
    expect(await usernames()).toEqual(["pip", "lyra"]);
  });
});

describe("leaving", () => {
  it("lets the DM remove a player, who can't use the old code to come back", async () => {
    const code = await makeCode();
    await join(pip, code);
    await join(lyra, code);

    expect((await remove(dm, await idOf(pip))).statusCode).toBe(204);
    expect(await usernames()).toEqual(["lyra"]);
    expect((await join(pip, code)).statusCode).toBe(404);
  });

  it("never lets a removed player back in when they rejoin at the same moment", async () => {
    const pipId = await idOf(pip);

    for (let round = 0; round < 20; round += 1) {
      const code = await makeCode();
      await join(pip, code);
      await Promise.all([remove(dm, pipId), join(pip, code), join(pip, code)]);
      expect(await usernames()).toEqual([]);
    }
  });

  it("lets a player leave, and keeps the code for the others", async () => {
    const code = await makeCode();
    await join(pip, code);

    expect((await remove(pip, await idOf(pip))).statusCode).toBe(204);
    expect(await sharing()).toEqual({ joinCode: code, members: [] });
  });

  it("keeps the code when there was nobody to remove", async () => {
    const code = await makeCode();

    expect((await remove(dm, await idOf(pip))).statusCode).toBe(404);
    expect((await sharing()).joinCode).toBe(code);
  });

  it("doesn't let players remove each other, or see or change the code", async () => {
    const code = await makeCode();
    await join(pip, code);
    await join(lyra, code);

    expect((await remove(pip, await idOf(lyra))).statusCode).toBe(404);
    expect((await pip.inject(`/campaigns/${id}/sharing`)).statusCode).toBe(404);
    const reset = await pip.inject({ method: "POST", url: `/campaigns/${id}/join-code` });
    expect(reset.statusCode).toBe(404);
    expect(await sharing()).toMatchObject({ joinCode: code, members: [{}, {}] });
  });
});
