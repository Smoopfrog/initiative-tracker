import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { App } from "../app";
import { getUser } from "../auth/requireUser";
import type { Pool } from "../db";
import { HttpError } from "../errors";
import { nameSchema } from "../schemas";
import { insertCampaign, listCampaigns, listJoinedCampaigns } from "./campaignRepository";

const createBody = z.object({ id: z.uuid().optional(), name: nameSchema });

export function campaignRoutes(app: App, pool: Pool) {
  /** `campaigns` are the ones the user runs, `joined` the ones they play in. */
  app.get("/campaigns", async (request) => {
    const { id } = getUser(request);
    const [campaigns, joined] = await Promise.all([
      listCampaigns(pool, id),
      listJoinedCampaigns(pool, id),
    ]);
    return { campaigns, joined };
  });

  app.post("/campaigns", { schema: { body: createBody } }, async (request, reply) => {
    const { id = randomUUID(), name } = request.body;

    if (!(await insertCampaign(pool, getUser(request).id, id, name))) {
      throw new HttpError(409, "A campaign with that id already exists");
    }

    return reply.code(201).send({ id, name, liveEncounterId: null });
  });
}
