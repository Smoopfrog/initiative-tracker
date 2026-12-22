import { afterAll, describe, expect, it } from "vitest";
import { buildApp } from "./app";

const app = buildApp();

app.get("/boom", async () => {
  throw new Error("secret database details");
});

afterAll(() => app.close());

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

  it("hides the details of unexpected errors", async () => {
    const response = await app.inject("/boom");

    expect(response.statusCode).toBe(500);
    expect(response.body).not.toContain("secret");
  });
});
