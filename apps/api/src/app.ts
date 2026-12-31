import cors from "@fastify/cors";
import websocket from "@fastify/websocket";
import Fastify, { type FastifyError } from "fastify";
import {
  hasZodFastifySchemaValidationErrors,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from "fastify-type-provider-zod";
import { privateAuthRoutes, publicAuthRoutes } from "./auth/authRoutes";
import { requireUser } from "./auth/requireUser";
import { campaignRoutes } from "./campaigns/campaignRoutes";
import { sharingRoutes } from "./campaigns/sharingRoutes";
import { characterRoutes } from "./characters/characterRoutes";
import { myCharacterRoutes } from "./characters/myCharacterRoutes";
import type { Pool } from "./db";
import { encounterRoutes } from "./encounters/encounterRoutes";
import { importRoutes } from "./import/importRoutes";
import { createLiveEncounters } from "./live/liveEncounters";
import { liveRoutes } from "./live/liveRoutes";
import { monsterRoutes } from "./monsters/monsterRoutes";

/** Postgres's code for pointing at a row that doesn't exist, like a deleted character. */
const FOREIGN_KEY_VIOLATION = "23503";

interface AppOptions {
  pool: Pool;
  /** Web pages allowed to call the API. The phone app isn't a web page, so it needs no entry. */
  corsOrigins?: string[];
  logger?: boolean;
  /** How often to check that live connections are still there. */
  heartbeatMs?: number;
  /** How long a new live connection has to sign in. */
  liveSignInMs?: number;
}

const createFastify = (logger: boolean) =>
  Fastify({ logger }).withTypeProvider<ZodTypeProvider>();

export type App = ReturnType<typeof createFastify>;

/** Builds the API without starting it, so tests can call routes without opening a port. */
export function buildApp({
  pool,
  corsOrigins = [],
  logger = false,
  heartbeatMs = 25_000,
  liveSignInMs = 5_000,
}: AppOptions): App {
  const app = createFastify(logger);

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  app.register(cors, {
    origin: corsOrigins,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
  });

  // Clients only ever send a short sign-in message, so refuse anything big.
  app.register(websocket, { options: { maxPayload: 1024 } });

  const live = createLiveEncounters(pool, app.log, heartbeatMs);
  app.addHook("onClose", async () => live.stop());

  // Every error has the same shape: { error: { message, issues? } }.
  app.setErrorHandler((error: FastifyError, request, reply) => {
    if (hasZodFastifySchemaValidationErrors(error)) {
      return reply.code(400).send({
        error: {
          message: "Invalid request",
          issues: error.validation.map((issue) => ({
            path: issue.instancePath,
            message: issue.message,
          })),
        },
      });
    }

    if (error.code === FOREIGN_KEY_VIOLATION) {
      return reply
        .code(409)
        .send({ error: { message: "That refers to something that no longer exists" } });
    }

    const statusCode = error.statusCode ?? 500;

    if (statusCode >= 500) {
      // Details go to the log only, so internals never reach a client.
      request.log.error(error);
      return reply.code(500).send({ error: { message: "Something went wrong" } });
    }

    return reply.code(statusCode).send({ error: { message: error.message } });
  });

  app.setNotFoundHandler((request, reply) =>
    reply.code(404).send({ error: { message: `No route for ${request.method} ${request.url}` } })
  );

  /** Checks the database too, since the API is no use without it. */
  app.get("/health", async () => {
    await pool.query("SELECT 1");
    return { status: "ok" };
  });

  app.decorateRequest("user", null);
  publicAuthRoutes(app, pool);

  // Signs in with its first message instead of a header. In register() so the
  // WebSocket plugin is ready before the route is added.
  app.register(async (scope) => liveRoutes(scope, live, liveSignInMs));

  // register() makes a separate scope, so requireUser only covers the routes in here.
  app.register(async (signedIn) => {
    requireUser(signedIn, pool);
    privateAuthRoutes(signedIn, pool, live);
    campaignRoutes(signedIn, pool, live);
    characterRoutes(signedIn, pool, live);
    myCharacterRoutes(signedIn, pool);
    encounterRoutes(signedIn, pool, live);
    importRoutes(signedIn, pool);
    monsterRoutes(signedIn, pool);
    sharingRoutes(signedIn, pool, live);
  });

  return app;
}
