import Fastify, { type FastifyError } from "fastify";
import {
  hasZodFastifySchemaValidationErrors,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from "fastify-type-provider-zod";
import { characterRoutes } from "./characters/characterRoutes";
import type { Pool } from "./db";

interface AppOptions {
  pool: Pool;
  logger?: boolean;
}

const createFastify = (logger: boolean) =>
  Fastify({ logger }).withTypeProvider<ZodTypeProvider>();

export type App = ReturnType<typeof createFastify>;

/** Builds the API without starting it, so tests can call routes without opening a port. */
export function buildApp({ pool, logger = false }: AppOptions): App {
  const app = createFastify(logger);

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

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

  characterRoutes(app, pool);

  return app;
}
