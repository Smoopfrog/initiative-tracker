import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../app";
import { createTestPool, emptyTables } from "../test/testDatabase";
import { signUpTestUser, type TestUser } from "../test/testUser";

const pool = createTestPool();
const app = buildApp({ pool });
let user: TestUser;
const pip = { name: "Pip", ac: 15, maxHp: 27, initiativeBonus: 4 };

const create = (body: object) => user.inject({ method: "POST", url: "/characters", body });

beforeEach(async () => {
  await emptyTables(pool);
  user = await signUpTestUser(app, "dungeon-master");
});

afterAll(async () => {
  await app.close();
  await pool.end();
});

describe("characters", () => {
  it("creates a character and lists the party by name, ignoring capitals", async () => {
    const created = await create({ ...pip, name: "  pip " });
    await create({ ...pip, name: "Thorin" });
    await create({ ...pip, name: "Lyra" });

    expect(created.statusCode).toBe(201);
    expect(created.json()).toEqual({
      ...pip,
      kind: "pc",
      name: "pip",
      id: expect.any(String),
    });

    const { characters } = (await user.inject("/characters")).json();
    expect(characters.map((c: { name: string }) => c.name)).toEqual(["Lyra", "pip", "Thorin"]);
  });

  it("keeps an id made by the app, and refuses to use it twice", async () => {
    const id = randomUUID();

    expect((await create({ ...pip, id })).json().id).toBe(id);
    expect((await create({ ...pip, id })).statusCode).toBe(409);
  });

  it("says which fields are wrong", async () => {
    const response = await create({ name: " ", ac: -1, maxHp: 1.5 });

    expect(response.statusCode).toBe(400);
    expect(response.json().error.issues.map((i: { path: string }) => i.path)).toEqual([
      "/name",
      "/ac",
      "/maxHp",
    ]);
  });

  it("changes only the fields given", async () => {
    const { id } = (await create(pip)).json();
    const response = await user.inject({
      method: "PATCH",
      url: `/characters/${id}`,
      body: { ac: 16, initiativeBonus: 0 },
    });

    expect(response.json()).toEqual({ ...pip, id, kind: "pc", ac: 16, initiativeBonus: 0 });
  });

  it("saves NPCs too, and never changes which kind a character is", async () => {
    const { id } = (await create({ ...pip, name: "Goblin", kind: "npc" })).json();
    const response = await user.inject({
      method: "PATCH",
      url: `/characters/${id}`,
      body: { kind: "pc", ac: 13 },
    });

    expect(response.json()).toMatchObject({ kind: "npc", ac: 13 });
    expect((await create({ ...pip, kind: "dragon" })).statusCode).toBe(400);
  });

  it("rejects an empty change", async () => {
    const response = await user.inject({
      method: "PATCH",
      url: `/characters/${randomUUID()}`,
      body: {},
    });

    expect(response.statusCode).toBe(400);
  });

  it("deletes a character, then answers 404", async () => {
    const { id } = (await create(pip)).json();
    const remove = () => user.inject({ method: "DELETE", url: `/characters/${id}` });

    expect((await remove()).statusCode).toBe(204);
    expect((await remove()).statusCode).toBe(404);
  });

  it("treats SQL in a name as plain text", async () => {
    const name = "Robert'); DROP TABLE characters;--";

    expect((await create({ ...pip, name })).json().name).toBe(name);
    expect((await user.inject("/characters")).json().characters).toHaveLength(1);
  });
});
