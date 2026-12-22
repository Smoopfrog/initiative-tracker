import type { InjectOptions } from "fastify";
import type { App } from "../app";

export const TEST_PASSWORD = "test-password-only";

/** Signs up a new account and returns an `inject` that makes requests as them. */
export async function signUpTestUser(app: App, username: string) {
  const response = await app.inject({
    method: "POST",
    url: "/auth/sign-up",
    body: { username, password: TEST_PASSWORD },
  });

  if (response.statusCode !== 201) {
    throw new Error(`Test sign-up failed: ${response.body}`);
  }

  const { token } = response.json<{ token: string }>();

  return {
    token,
    inject: (options: string | InjectOptions) =>
      app.inject({
        ...(typeof options === "string" ? { url: options } : options),
        headers: { authorization: `Bearer ${token}` },
      }),
  };
}

export type TestUser = Awaited<ReturnType<typeof signUpTestUser>>;
