import type { App } from "../app";
import { getUser } from "../auth/requireUser";
import type { Pool } from "../db";
import { HttpError } from "../errors";
import { idParams, signedSchema } from "../schemas";
import { listOwnCharacters, saveOwnCharacter } from "./characterRepository";
import { characterDetails } from "./characterRoutes";

const saveBody = characterDetails.extend({ initiativeBonus: signedSchema.default(0) });

/**
 * The characters someone plays, which are theirs and not part of any campaign.
 * Changing some fields and deleting work like for any other character.
 */
export function myCharacterRoutes(app: App, pool: Pool) {
  app.get("/my-characters", async (request) => ({
    characters: await listOwnCharacters(pool, getUser(request).id),
  }));

  /** Makes a character, or replaces it, so the app can safely try again. */
  app.put(
    "/my-characters/:id",
    { schema: { params: idParams, body: saveBody } },
    async (request) => {
      const { id } = request.params;
      const character = await saveOwnCharacter(pool, getUser(request).id, id, request.body);

      if (!character) {
        throw new HttpError(409, "A character with that id already exists");
      }

      return character;
    }
  );
}
