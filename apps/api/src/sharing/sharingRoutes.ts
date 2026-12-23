import { z } from "zod";
import type { App } from "../app";
import { getUser } from "../auth/requireUser";
import { withTransaction, type Pool } from "../db";
import { HttpError, notFound } from "../errors";
import { findAccess } from "../encounters/access";
import type { LiveEncounters } from "../live/liveEncounters";
import { idParams } from "../schemas";
import { createJoinCode, joinCodeSchema } from "./joinCode";
import {
  addMember,
  findByJoinCode,
  findSharing,
  listPlayableCharacters,
  removeMember,
  setJoinCode,
  setPlayedCharacter,
} from "./sharingRepository";

/** Postgres's code for breaking a unique constraint. */
const UNIQUE_VIOLATION = "23505";

const playBody = z.object({ characterId: z.uuid().nullable() });
const joinBody = z.object({ code: joinCodeSchema });
const memberParams = idParams.extend({ userId: z.uuid() });

export function sharingRoutes(app: App, pool: Pool, live: LiveEncounters) {
  /** For the DM: the current code and who has joined. */
  app.get("/encounters/:id/sharing", { schema: { params: idParams } }, async (request) => {
    const sharing = await findSharing(pool, getUser(request).id, request.params.id);

    if (!sharing) {
      throw notFound("Encounter");
    }

    return sharing;
  });

  /** For the DM: makes the first code, or replaces it. People who already joined stay. */
  app.post("/encounters/:id/join-code", { schema: { params: idParams } }, async (request) => {
    const joinCode = createJoinCode();

    if (!(await setJoinCode(pool, getUser(request).id, request.params.id, joinCode))) {
      throw notFound("Encounter");
    }

    return { joinCode };
  });

  /** For a player. */
  app.post("/join", { schema: { body: joinBody } }, async (request) => {
    const user = getUser(request);

    return withTransaction(pool, async (client) => {
      const encounter = await findByJoinCode(client, request.body.code);

      if (!encounter) {
        throw new HttpError(404, "That code doesn't work. Ask your DM for the current one");
      }

      if (encounter.ownerId === user.id) {
        throw new HttpError(409, "That's your own encounter");
      }

      await addMember(client, encounter.id, user.id);
      const { id, name, dm } = encounter;
      return { id, name, dm };
    });
  });

  /** The characters a player can pick from, and who has been picked. */
  app.get("/encounters/:id/characters", { schema: { params: idParams } }, async (request) => {
    if (!(await findAccess(pool, getUser(request).id, request.params.id))) {
      throw notFound("Encounter");
    }

    return { characters: await listPlayableCharacters(pool, request.params.id) };
  });

  /** A player picks who they play, or null to let someone else have them. */
  app.put(
    "/encounters/:id/my-character",
    { schema: { params: idParams, body: playBody } },
    async (request, reply) => {
      const user = getUser(request);
      const { id } = request.params;
      const access = await findAccess(pool, user.id, id);

      if (!access) {
        throw notFound("Encounter");
      }

      if (access.role === "dm") {
        throw new HttpError(409, "The DM already controls every character");
      }

      try {
        if (!(await setPlayedCharacter(pool, id, user.id, request.body.characterId))) {
          throw notFound("Character");
        }
      } catch (error) {
        // The database decides, so two players picking at once can't both win.
        if ((error as { code?: string }).code === UNIQUE_VIOLATION) {
          throw new HttpError(409, "Someone else is already playing that character");
        }

        throw error;
      }

      void live.refresh(id);
      return reply.code(204).send();
    }
  );

  /** The DM removes someone, or a player leaves. */
  app.delete(
    "/encounters/:id/members/:userId",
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
      void live.refresh(id);
      return reply.code(204).send();
    }
  );
}
