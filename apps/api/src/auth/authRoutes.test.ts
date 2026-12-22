import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../app";
import { createTestPool, emptyTables } from "../test/testDatabase";
import { signUpTestUser, TEST_PASSWORD, type TestUser } from "../test/testUser";

const pool = createTestPool();
const app = buildApp({ pool });
let user: TestUser;

const post = (path: string, username: string, password: string) =>
  app.inject({ method: "POST", url: `/auth/${path}`, body: { username, password } });

beforeEach(async () => {
  await emptyTables(pool);
  user = await signUpTestUser(app, "Pip");
});

afterAll(async () => {
  await app.close();
  await pool.end();
});

describe("accounts", () => {
  it("signs up, and the token works", async () => {
    expect((await user.inject("/auth/me")).json().user).toMatchObject({ username: "Pip" });
  });

  it("signs in, ignoring capitals in the username", async () => {
    const response = await post("sign-in", "pip", TEST_PASSWORD);

    expect(response.statusCode).toBe(200);
    expect(response.json().user.username).toBe("Pip");
  });

  it("gives the same answer for a wrong password and an unknown username", async () => {
    const wrongPassword = await post("sign-in", "Pip", "not-the-password");
    const unknownUser = await post("sign-in", "Nobody", TEST_PASSWORD);

    expect(wrongPassword.statusCode).toBe(401);
    expect(unknownUser.statusCode).toBe(401);
    expect(wrongPassword.body).toBe(unknownUser.body);
  });

  it("refuses a taken username, a short password and odd characters", async () => {
    expect((await post("sign-up", "PIP", TEST_PASSWORD)).statusCode).toBe(409);
    expect((await post("sign-up", "Lyra", "short")).statusCode).toBe(400);
    expect((await post("sign-up", "Ly ra", TEST_PASSWORD)).statusCode).toBe(400);
  });

  it("signs out one device and leaves the others", async () => {
    const other = (await post("sign-in", "Pip", TEST_PASSWORD)).json().token;
    await user.inject({ method: "POST", url: "/auth/sign-out" });
    const otherDevice = await app.inject({
      url: "/auth/me",
      headers: { authorization: `Bearer ${other}` },
    });

    expect((await user.inject("/auth/me")).statusCode).toBe(401);
    expect(otherDevice.statusCode).toBe(200);
  });

  it("refuses an expired session", async () => {
    await pool.query("UPDATE sessions SET expires_at = now() - interval '1 second'");

    expect((await user.inject("/auth/me")).statusCode).toBe(401);
  });

  it("stores neither the password nor the token", async () => {
    const { rows } = await pool.query(
      "SELECT u.password_hash, encode(s.token_hash, 'escape') AS token FROM users u, sessions s"
    );

    expect(JSON.stringify(rows)).not.toContain(TEST_PASSWORD);
    expect(JSON.stringify(rows)).not.toContain(user.token);
  });

  it.each(["/auth/me", "/characters", "/encounters"])("needs sign-in for %s", async (url) => {
    expect((await app.inject(url)).statusCode).toBe(401);
  });
});
