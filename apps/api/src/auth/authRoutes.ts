import { z } from "zod";
import type { App } from "../app";
import type { Pool } from "../db";
import { HttpError } from "../errors";
import type { LiveEncounters } from "../live/liveEncounters";
import { createSession, deleteSession, findUserByUsername, insertUser } from "./authRepository";
import { hashPassword, verifyPassword } from "./passwords";
import { getToken, getUser } from "./requireUser";

const signUpBody = z.object({
  username: z
    .string()
    .trim()
    .min(3, "Use at least 3 characters")
    .max(30, "Use at most 30 characters")
    .regex(/^[\w-]*$/, "Use only letters, numbers, - and _"),
  password: z.string().min(8, "Use at least 8 characters").max(200, "Use at most 200 characters"),
});

// No rules here beyond a size limit: a wrong password is just wrong.
const signInBody = z.object({
  username: z.string().trim().max(200),
  password: z.string().max(200),
});

/** Checked when the username doesn't exist, so that takes as long as a wrong password. */
const unusedHash = hashPassword("nobody has this password");

/** Open to everyone. */
export function publicAuthRoutes(app: App, pool: Pool) {
  app.post("/auth/sign-up", { schema: { body: signUpBody } }, async (request, reply) => {
    const { username, password } = request.body;
    const user = await insertUser(pool, username, await hashPassword(password));

    if (!user) {
      throw new HttpError(409, "That username is taken");
    }

    return reply.code(201).send({ token: await createSession(pool, user.id), user });
  });

  app.post("/auth/sign-in", { schema: { body: signInBody } }, async (request) => {
    const { username, password } = request.body;
    const found = await findUserByUsername(pool, username);
    const matches = await verifyPassword(password, found?.passwordHash ?? (await unusedHash));

    if (!found || !matches) {
      // The same message for both, so it doesn't reveal which usernames exist.
      throw new HttpError(401, "Wrong username or password");
    }

    const user = { id: found.id, username: found.username };
    return { token: await createSession(pool, user.id), user };
  });
}

/** Must be added after requireUser. */
export function privateAuthRoutes(app: App, pool: Pool, live: LiveEncounters) {
  app.get("/auth/me", async (request) => ({ user: getUser(request) }));

  /** Signs out this device only. */
  app.post("/auth/sign-out", async (request, reply) => {
    const token = getToken(request)!;
    await deleteSession(pool, token);
    live.signOut(token);
    return reply.code(204).send();
  });
}
