import Fastify, { type FastifyError } from "fastify";
import {
  hasZodFastifySchemaValidationErrors,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from "fastify-type-provider-zod";

interface AppOptions {
  logger?: boolean;
}

/** Builds the API without starting it, so tests can call routes without opening a port. */
export function buildApp({ logger = false }: AppOptions = {}) {
  const app = Fastify({ logger }).withTypeProvider<ZodTypeProvider>();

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

  app.get("/health", async () => ({ status: "ok" }));

  return app;
}

export type App = ReturnType<typeof buildApp>;
