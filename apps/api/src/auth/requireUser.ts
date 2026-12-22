import type { FastifyRequest } from "fastify";
import type { App } from "../app";
import type { Pool } from "../db";
import { HttpError } from "../errors";
import { findUserByToken, type User } from "./authRepository";

declare module "fastify" {
  interface FastifyRequest {
    /** Set by requireUser on every route that needs sign-in. Use getUser to read it. */
    user: User | null;
  }
}

export function getToken(request: FastifyRequest): string | null {
  return /^Bearer (\S+)$/.exec(request.headers.authorization ?? "")?.[1] ?? null;
}

export function getUser(request: FastifyRequest): User {
  if (!request.user) {
    throw new Error("This route isn't behind requireUser");
  }

  return request.user;
}

/** Every route added to `app` after this needs a valid token. */
export function requireUser(app: App, pool: Pool) {
  app.addHook("onRequest", async (request) => {
    const token = getToken(request);
    request.user = token ? await findUserByToken(pool, token) : null;

    if (!request.user) {
      throw new HttpError(401, "Sign in first");
    }
  });
}
