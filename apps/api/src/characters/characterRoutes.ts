import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { App } from "../app";
import { getUser } from "../auth/requireUser";
import { findOrCreateCampaign, ownsCampaign } from "../campaigns/campaignRepository";
import { withTransaction, type Pool } from "../db";
import { HttpError, notFound } from "../errors";
import type { LiveEncounters } from "../live/liveEncounters";
import { idParams, maxHpSchema, nameSchema, signedSchema, statSchema } from "../schemas";
import {
  deleteCharacter,
  insertCharacter,
  listCharacters,
  updateCharacter,
} from "./characterRepository";

/** Fixed once saved, so it isn't one of the details that can be changed. */
export const characterKind = z.enum(["pc", "npc"]).default("pc");

export const characterDetails = z.object({
  name: nameSchema,
  ac: statSchema,
  maxHp: maxHpSchema,
  initiativeBonus: signedSchema,
});

const createBody = characterDetails.extend({
  /** The app makes ids itself so it can work offline. Left out, the server makes one. */
  id: z.uuid().optional(),
  /** Whose party a player character joins. Left out, the user's first campaign. */
  campaignId: z.uuid().optional(),
  kind: characterKind,
  initiativeBonus: signedSchema.default(0),
});

const listQuery = z.object({ campaignId: z.uuid().optional() });

const updateBody = characterDetails
  .partial()
  .refine((changes) => Object.keys(changes).length > 0, "Give at least one field to change");

export function characterRoutes(app: App, pool: Pool, live: LiveEncounters) {
  app.get("/characters", { schema: { querystring: listQuery } }, async (request) => ({
    characters: await listCharacters(pool, getUser(request).id, request.query.campaignId),
  }));

  app.post("/characters", { schema: { body: createBody } }, async (request, reply) => {
    const { id = randomUUID(), campaignId, ...values } = request.body;
    const user = getUser(request);

    const character = await withTransaction(pool, async (client) => {
      if (campaignId && !(await ownsCampaign(client, user.id, campaignId))) {
        throw notFound("Campaign");
      }

      const party =
        values.kind === "npc" ? null : (campaignId ?? (await findOrCreateCampaign(client, user)));
      return insertCharacter(client, user.id, { id, ...values }, party);
    });

    if (!character) {
      throw new HttpError(409, "A character with that id already exists");
    }

    return reply.code(201).send(character);
  });

  app.patch(
    "/characters/:id",
    { schema: { params: idParams, body: updateBody } },
    async (request) => {
      const character = await updateCharacter(
        pool,
        getUser(request).id,
        request.params.id,
        request.body
      );

      if (!character) {
        throw notFound("Character");
      }

      return character;
    }
  );

  app.delete("/characters/:id", { schema: { params: idParams } }, async (request, reply) => {
    if (!(await deleteCharacter(pool, getUser(request).id, request.params.id))) {
      throw notFound("Character");
    }

    // Whoever played them now plays nobody.
    live.refreshOwnedBy(getUser(request).id);
    return reply.code(204).send();
  });
}
