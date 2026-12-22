import { afterAll, describe, expect, it } from "vitest";
import { buildApp } from "./app";
import { createTestPool } from "./test/testDatabase";

const pool = createTestPool();
const app = buildApp({ pool, corsOrigins: ["http://localhost:8081"] });

app.get("/boom", async () => {
  throw new Error("secret database details");
});

afterAll(async () => {
  await app.close();
  await pool.end();
});

describe("the API", () => {
  it("answers the health check", async () => {
    const response = await app.inject("/health");

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: "ok" });
  });

  it("answers unknown routes with a JSON 404", async () => {
    const response = await app.inject("/nope");

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({ error: { message: "No route for GET /nope" } });
  });

  it("lets the web app call it, but not other sites", async () => {
    const allowedOrigin = async (origin: string) =>
      (await app.inject({ url: "/health", headers: { origin } })).headers[
        "access-control-allow-origin"
      ];

    expect(await allowedOrigin("http://localhost:8081")).toBe("http://localhost:8081");
    expect(await allowedOrigin("https://evil.example")).toBeUndefined();
  });

  it("hides the details of unexpected errors", async () => {
    const response = await app.inject("/boom");

    expect(response.statusCode).toBe(500);
    expect(response.body).not.toContain("secret");
  });
});
