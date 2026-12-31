import { z } from "zod";
import type { App } from "../app";
import { getUser } from "../auth/requireUser";
import { withTransaction, type Pool } from "../db";
import { HttpError, notFound } from "../errors";
import type { LiveEncounters } from "../live/liveEncounters";
import { idParams } from "../schemas";
import { createJoinCode, joinCodeSchema } from "./joinCode";
import { chooseCharacter, joinFight } from "./playedCharacter";
import {
  addMember,
  findByJoinCode,
  findCampaignRole,
  findSharing,
  listPlayableCharacters,
  removeMember,
  setJoinCode,
} from "./sharingRepository";

/** Postgres's code for breaking a unique constraint. */
const UNIQUE_VIOLATION = "23505";

const playBody = z.object({ characterId: z.uuid().nullable() });
const joinBody = z.object({ code: joinCodeSchema });
const memberParams = idParams.extend({ userId: z.uuid() });

export function sharingRoutes(app: App, pool: Pool, live: LiveEncounters) {
  /** For the DM: the current code and who has joined. */
  app.get("/campaigns/:id/sharing", { schema: { params: idParams } }, async (request) => {
    const sharing = await findSharing(pool, getUser(request).id, request.params.id);

    if (!sharing) {
      throw notFound("Campaign");
    }

    return sharing;
  });

  /** For the DM: makes the first code, or replaces it. People who already joined stay. */
  app.post("/campaigns/:id/join-code", { schema: { params: idParams } }, async (request) => {
    const joinCode = createJoinCode();

    if (!(await setJoinCode(pool, getUser(request).id, request.params.id, joinCode))) {
      throw notFound("Campaign");
    }

    return { joinCode };
  });

  /** For a player. */
  app.post("/join", { schema: { body: joinBody } }, async (request) => {
    const user = getUser(request);

    return withTransaction(pool, async (client) => {
      const campaign = await findByJoinCode(client, request.body.code);

      if (!campaign) {
        throw new HttpError(404, "That code doesn't work. Ask your DM for the current one");
      }

      if (campaign.ownerId === user.id) {
        throw new HttpError(409, "That's your own campaign");
      }

      await addMember(client, campaign.id, user.id);
      const { id, name, dm, liveEncounterId } = campaign;
      return { id, name, dm, liveEncounterId };
    });
  });

  /** The DM's party, and who plays each one. A player's own are in /my-characters. */
  app.get("/campaigns/:id/characters", { schema: { params: idParams } }, async (request) => {
    if (!(await findCampaignRole(pool, getUser(request).id, request.params.id))) {
      throw notFound("Campaign");
    }

    return { characters: await listPlayableCharacters(pool, request.params.id) };
  });

  /** A player picks one of the DM's characters or their own, or null for nobody. */
  app.put(
    "/campaigns/:id/my-character",
    { schema: { params: idParams, body: playBody } },
    async (request, reply) => {
      const user = getUser(request);
      const { id } = request.params;
      const role = await findCampaignRole(pool, user.id, id);

      if (!role) {
        throw notFound("Campaign");
      }

      if (role === "dm") {
        throw new HttpError(409, "The DM already controls every character");
      }

      try {
        await withTransaction(pool, (client) =>
          chooseCharacter(client, user.id, id, request.body.characterId)
        );
      } catch (error) {
        // The database decides, so two players picking at once can't both win.
        if ((error as { code?: string }).code === UNIQUE_VIOLATION) {
          throw new HttpError(409, "Someone else is already playing that character");
        }

        throw error;
      }

      live.refreshCampaign(id);
      return reply.code(204).send();
    }
  );

  /** A player adds the character they picked to the live encounter. */
  app.post(
    "/campaigns/:id/my-character/join-fight",
    { schema: { params: idParams } },
    async (request, reply) => {
      const { id } = request.params;
      await withTransaction(pool, (client) => joinFight(client, getUser(request).id, id));
      live.refreshCampaign(id);
      return reply.code(204).send();
    }
  );

  /** The DM removes someone, or a player leaves. */
  app.delete(
    "/campaigns/:id/members/:userId",
    { schema: { params: memberParams } },
    async (request, reply) => {
      const user = getUser(request);
      const { id, userId } = request.params;

      await withTransaction(pool, async (client) => {
        // Someone who was removed still knows the code, so it has to change too.
        const mayRemove =
          userId === user.id || (await setJoinCode(client, user.id, id, createJoinCode()));

        if (!mayRemove || !(await removeMember(client, id, userId))) {
          throw notFound("Member");
        }
      });

      // Closes their connection.
      live.refreshCampaign(id);
      return reply.code(204).send();
    }
  );
}
