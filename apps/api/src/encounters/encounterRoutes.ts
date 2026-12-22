import { randomUUID } from "node:crypto";
import { encounterReducer, initialEncounterState } from "@initiative/shared";
import { z } from "zod";
import type { App } from "../app";
import { withTransaction, type Pool } from "../db";
import { HttpError, notFound } from "../errors";
import { idParams, nameSchema } from "../schemas";
import { actionSchema } from "./actionSchema";
import {
  deleteEncounter,
  insertEncounter,
  listEncounters,
  loadEncounter,
  saveEncounterChanges,
  type Encounter,
} from "./encounterRepository";

const createBody = z.object({
  /** As with characters, the app can make its own id. */
  id: z.uuid().optional(),
  name: nameSchema,
});

const actionBody = z.object({
  action: actionSchema,
  /**
   * The version the client was looking at. If the encounter has changed since,
   * the action is refused. Send it for actions that must not happen twice,
   * like "next turn" tapped on two phones or a request being retried.
   */
  expectedVersion: z.int().min(1).optional(),
});

export function encounterRoutes(app: App, pool: Pool) {
  app.get("/encounters", async () => ({ encounters: await listEncounters(pool) }));

  app.post("/encounters", { schema: { body: createBody } }, async (request, reply) => {
    const { id = randomUUID(), name } = request.body;

    if (!(await insertEncounter(pool, id, name))) {
      throw new HttpError(409, "An encounter with that id already exists");
    }

    const encounter: Encounter = { id, name, version: 1, state: initialEncounterState };
    return reply.code(201).send(encounter);
  });

  app.get("/encounters/:id", { schema: { params: idParams } }, async (request) => {
    const encounter = await withTransaction(pool, (client) =>
      loadEncounter(client, request.params.id, "SHARE")
    );

    if (!encounter) {
      throw notFound("Encounter");
    }

    return encounter;
  });

  /** Every change goes through here, using the same reducer as the app. */
  app.post(
    "/encounters/:id/actions",
    { schema: { params: idParams, body: actionBody } },
    async (request): Promise<Encounter> => {
      const { action, expectedVersion } = request.body;

      return withTransaction(pool, async (client) => {
        const encounter = await loadEncounter(client, request.params.id, "UPDATE");

        if (!encounter) {
          throw notFound("Encounter");
        }

        if (expectedVersion !== undefined && expectedVersion !== encounter.version) {
          throw new HttpError(409, "The encounter has changed. Reload it and try again.");
        }

        const state = encounterReducer(encounter.state, action);

        // The reducer returns the same object when an action doesn't apply.
        if (state === encounter.state) {
          return encounter;
        }

        const version = await saveEncounterChanges(client, encounter.id, encounter.state, state);
        return { ...encounter, version, state };
      });
    }
  );

  app.delete("/encounters/:id", { schema: { params: idParams } }, async (request, reply) => {
    if (!(await deleteEncounter(pool, request.params.id))) {
      throw notFound("Encounter");
    }

    return reply.code(204).send();
  });
}
