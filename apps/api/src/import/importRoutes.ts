import { randomUUID } from "node:crypto";
import {
  initialEncounterState,
  parseSavedEncounter,
  SAVE_FORMAT_VERSION,
  type EncounterState,
} from "@initiative/shared";
import { z } from "zod";
import type { App } from "../app";
import { getUser } from "../auth/requireUser";
import { findOrCreateCampaign } from "../campaigns/campaignRepository";
import { insertCharacter } from "../characters/characterRepository";
import { characterDetails, characterKind } from "../characters/characterRoutes";
import { withTransaction, type Pool } from "../db";
import { combatantDetails, combatantId, condition } from "../encounters/actionSchema";
import { insertEncounter, saveEncounterChanges } from "../encounters/encounterRepository";
import { HttpError } from "../errors";
import { nameSchema } from "../schemas";

const importBody = z.object({
  characters: z.array(characterDetails.extend({ id: z.uuid(), kind: characterKind })).max(100),
  encounter: z.object({
    name: nameSchema,
    state: z.object({
      combatants: z
        .array(
          combatantDetails.extend({
            id: combatantId,
            name: nameSchema,
            conditions: z.array(condition).max(100),
          })
        )
        .max(500),
      round: z.int().min(0).max(100_000),
      activeCombatantId: combatantId.nullable(),
    }),
  }),
});

/** Moves a party and fight saved on a device into an account that's still empty. */
export function importRoutes(app: App, pool: Pool) {
  app.post("/import", { schema: { body: importBody } }, async (request, reply) => {
    const user = getUser(request);
    const { characters, encounter } = request.body;
    const state = repair(encounter.state, new Set(characters.map((c) => c.id)));

    // One transaction: either everything is imported or nothing is.
    await withTransaction(pool, async (client) => {
      const campaignId = await findOrCreateCampaign(client, user);

      for (const character of characters) {
        const party = character.kind === "pc" ? campaignId : null;

        if (!(await insertCharacter(client, user.id, character, party))) {
          throw new HttpError(409, "This party has already been imported");
        }
      }

      const id = randomUUID();
      await insertEncounter(client, user, id, encounter.name, campaignId);
      await saveEncounterChanges(client, id, initialEncounterState, state);
    });

    return reply.code(204).send();
  });
}

/** Applies the same checks as loading a save on the device: sorted, HP in range, a real active combatant. */
function repair(saved: unknown, characterIds: Set<string>): EncounterState {
  const result = parseSavedEncounter({ version: SAVE_FORMAT_VERSION, encounter: saved });

  if (!result.ok) {
    throw new HttpError(400, result.error);
  }

  return {
    ...result.state,
    // On the device, a combatant keeps its link after its character is removed.
    combatants: result.state.combatants.map(({ characterId, ...rest }) =>
      characterId && characterIds.has(characterId) ? { ...rest, characterId } : rest
    ),
  };
}
