import { z } from "zod";
import type { App } from "../app";
import { getUser } from "../auth/requireUser";
import { withTransaction, type Pool } from "../db";
import { HttpError, notFound } from "../errors";
import { idParams } from "../schemas";
import { createJoinCode, joinCodeSchema } from "./joinCode";
import {
  addMember,
  findByJoinCode,
  findSharing,
  removeMember,
  setJoinCode,
} from "./sharingRepository";

const joinBody = z.object({ code: joinCodeSchema });
const memberParams = idParams.extend({ userId: z.uuid() });

export function sharingRoutes(app: App, pool: Pool) {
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

      return reply.code(204).send();
    }
  );
}
