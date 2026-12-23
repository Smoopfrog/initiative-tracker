import cors from "@fastify/cors";
import Fastify, { type FastifyError } from "fastify";
import {
  hasZodFastifySchemaValidationErrors,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from "fastify-type-provider-zod";
import { privateAuthRoutes, publicAuthRoutes } from "./auth/authRoutes";
import { requireUser } from "./auth/requireUser";
import { characterRoutes } from "./characters/characterRoutes";
import type { Pool } from "./db";
import { encounterRoutes } from "./encounters/encounterRoutes";
import { importRoutes } from "./import/importRoutes";
import { sharingRoutes } from "./sharing/sharingRoutes";

/** Postgres's code for pointing at a row that doesn't exist, like a deleted character. */
const FOREIGN_KEY_VIOLATION = "23503";

interface AppOptions {
  pool: Pool;
  /** Web pages allowed to call the API. The phone app isn't a web page, so it needs no entry. */
  corsOrigins?: string[];
  logger?: boolean;
}

const createFastify = (logger: boolean) =>
  Fastify({ logger }).withTypeProvider<ZodTypeProvider>();

export type App = ReturnType<typeof createFastify>;

/** Builds the API without starting it, so tests can call routes without opening a port. */
export function buildApp({ pool, corsOrigins = [], logger = false }: AppOptions): App {
  const app = createFastify(logger);

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  app.register(cors, {
    origin: corsOrigins,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
  });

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

  // register() makes a separate scope, so requireUser only covers the routes in here.
  app.register(async (signedIn) => {
    requireUser(signedIn, pool);
    privateAuthRoutes(signedIn, pool);
    characterRoutes(signedIn, pool);
    encounterRoutes(signedIn, pool);
    importRoutes(signedIn, pool);
    sharingRoutes(signedIn, pool);
  });

  return app;
}
