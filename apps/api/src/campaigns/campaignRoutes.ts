import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { App } from "../app";
import { getUser } from "../auth/requireUser";
import { withTransaction, type Pool } from "../db";
import { insertEncounter } from "../encounters/encounterRepository";
import { HttpError, notFound } from "../errors";
import type { LiveEncounters } from "../live/liveEncounters";
import { idParams, nameSchema } from "../schemas";
import {
  deleteCampaign,
  insertCampaign,
  listCampaigns,
  listJoinedCampaigns,
  ownsCampaign,
  renameCampaign,
} from "./campaignRepository";

const createBody = z.object({ id: z.uuid().optional(), name: nameSchema });
const renameBody = z.object({ name: nameSchema });

export function campaignRoutes(app: App, pool: Pool, live: LiveEncounters) {
  /** `campaigns` are the ones the user runs, `joined` the ones they play in. */
  app.get("/campaigns", async (request) => {
    const { id } = getUser(request);
    const [campaigns, joined] = await Promise.all([
      listCampaigns(pool, id),
      listJoinedCampaigns(pool, id),
    ]);
    return { campaigns, joined };
  });

  /** Comes with an empty encounter, so there's always one to open. */
  app.post("/campaigns", { schema: { body: createBody } }, async (request, reply) => {
    const { id = randomUUID(), name } = request.body;

    const user = getUser(request);
    const liveEncounterId = randomUUID();

    await withTransaction(pool, async (client) => {
      if (!(await insertCampaign(client, user.id, id, name))) {
        throw new HttpError(409, "A campaign with that id already exists");
      }

      await insertEncounter(client, user, liveEncounterId, "First encounter", id);
    });

    return reply.code(201).send({ id, name, liveEncounterId });
  });

  app.patch(
    "/campaigns/:id",
    { schema: { params: idParams, body: renameBody } },
    async (request, reply) => {
      const { id } = request.params;

      if (!(await renameCampaign(pool, getUser(request).id, id, request.body.name))) {
        throw notFound("Campaign");
      }

      return reply.code(204).send();
    }
  );

  /** Deletes its party and encounters too. */
  app.delete("/campaigns/:id", { schema: { params: idParams } }, async (request, reply) => {
    const encounterIds = await withTransaction(pool, async (client) => {
      if (!(await ownsCampaign(client, getUser(request).id, request.params.id))) {
        throw notFound("Campaign");
      }

      return deleteCampaign(client, request.params.id);
    });

    // Closes everyone's connections.
    encounterIds.forEach((id) => void live.refresh(id));
    return reply.code(204).send();
  });
}
