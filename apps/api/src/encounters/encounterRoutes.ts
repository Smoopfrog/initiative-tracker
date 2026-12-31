import { randomUUID } from "node:crypto";
import {
  canPlayerDo,
  encounterReducer,
  isCharacterDetails,
  type EncounterAction,
} from "@initiative/shared";
import { z } from "zod";
import type { App } from "../app";
import { getUser } from "../auth/requireUser";
import { findCampaignOwner, ownsCampaign } from "../campaigns/campaignRepository";
import { isAvailableInCampaign, updateCharacter } from "../characters/characterRepository";
import { withTransaction, type Pool, type Queryable } from "../db";
import { HttpError, notFound } from "../errors";
import type { LiveEncounters } from "../live/liveEncounters";
import { idParams, nameSchema } from "../schemas";
import { actionSchema, combatantId } from "./actionSchema";
import {
  deleteEncounter,
  insertEncounter,
  listEncounters,
  listJoinedEncounters,
  loadEncounter,
  recordAction,
  renameEncounter,
  saveEncounterChanges,
  setLiveEncounter,
} from "./encounterRepository";
import { toResponse, type EncounterResponse } from "./encounterResponse";

const createBody = z.object({
  /** As with characters, the app can make its own id. */
  id: z.uuid().optional(),
  /** Left out, it goes in the user's first campaign. */
  campaignId: z.uuid().optional(),
  name: nameSchema,
});

const renameBody = z.object({ name: nameSchema });

const actionBody = z.object({
  /** Made by the client, and the same on every retry, so a change is never made twice. */
  actionId: z.uuid(),
  action: actionSchema,
  /**
   * The turn the client was looking at. If it has moved on since, the action is
   * refused. Send it with actions that change the turn, so "next turn" tapped on
   * two phones moves one turn. Other changes, like damage, don't get in the way.
   */
  expectedTurn: z
    .object({ round: z.int().min(0), activeCombatantId: combatantId.nullable() })
    .optional(),
});

/** The saved character an action links a combatant to, if it does. */
function linkedCharacterId(action: EncounterAction): string | undefined {
  switch (action.type) {
    case "addCombatant":
      return action.combatant.characterId;
    case "updateCombatant":
      return action.changes.characterId;
    default:
      return undefined;
  }
}

/**
 * A player editing their character means it for good, so it changes in the DM's
 * library too. The DM's own edits in a fight stay in that fight.
 */
async function saveOwnCharacter(
  db: Queryable,
  campaignId: string,
  characterId: string | null,
  action: EncounterAction
) {
  if (action.type !== "updateCombatant" || !characterId || !isCharacterDetails(action.changes)) {
    return;
  }

  const ownerId = await findCampaignOwner(db, campaignId);

  if (ownerId) {
    await updateCharacter(db, ownerId, characterId, action.changes);
  }
}

export function encounterRoutes(app: App, pool: Pool, live: LiveEncounters) {
  /** `encounters` are the user's own, `joined` the live ones they play in. */
  app.get("/encounters", async (request) => {
    const { id } = getUser(request);
    const [encounters, joined] = await Promise.all([
      listEncounters(pool, id),
      listJoinedEncounters(pool, id),
    ]);
    return { encounters, joined };
  });

  app.post("/encounters", { schema: { body: createBody } }, async (request, reply) => {
    const { id = randomUUID(), name } = request.body;
    const user = getUser(request);

    const created = await withTransaction(pool, async (client) => {
      const wanted = request.body.campaignId;

      if (wanted && !(await ownsCampaign(client, user.id, wanted))) {
        throw notFound("Campaign");
      }

      // Opened again for its campaign's settings.
      return (
        (await insertEncounter(client, user, id, name, wanted)) &&
        loadEncounter(client, user.id, id, "SHARE")
      );
    });

    if (!created) {
      throw new HttpError(409, "An encounter with that id already exists");
    }

    return reply.code(201).send(toResponse(created.encounter, created.access));
  });

  app.get("/encounters/:id", { schema: { params: idParams } }, async (request) => {
    const opened = await withTransaction(pool, (client) =>
      loadEncounter(client, getUser(request).id, request.params.id, "SHARE")
    );

    if (!opened) {
      throw notFound("Encounter");
    }

    return toResponse(opened.encounter, opened.access);
  });

  /** Every change goes through here, using the same reducer as the app. */
  app.post(
    "/encounters/:id/actions",
    { schema: { params: idParams, body: actionBody } },
    async (request): Promise<EncounterResponse> => {
      const { actionId, action, expectedTurn } = request.body;
      const userId = getUser(request).id;

      const response = await withTransaction(pool, async (client) => {
        const opened = await loadEncounter(client, userId, request.params.id, "UPDATE");

        if (!opened) {
          throw notFound("Encounter");
        }

        const { encounter, access } = opened;

        if (
          access.role === "player" &&
          !canPlayerDo(
            encounter.state,
            action,
            access.characterId,
            encounter.settings.playersEditStats
          )
        ) {
          throw new HttpError(403, "You can only change your own character");
        }

        // A retry of a change that did get through. Checked before the turn, which
        // may have moved on since. If the action is refused below, this is
        // rolled back with everything else, so it isn't remembered as made.
        if (!(await recordAction(client, encounter.id, actionId))) {
          return toResponse(encounter, access);
        }

        if (
          expectedTurn &&
          (expectedTurn.round !== encounter.state.round ||
            expectedTurn.activeCombatantId !== encounter.state.activeCombatantId)
        ) {
          throw new HttpError(409, "The turn was already changed on another device");
        }

        const characterId = linkedCharacterId(action);

        // Only the DM gets this far with a character, so it must be one of theirs.
        if (
          characterId &&
          !(await isAvailableInCampaign(client, userId, characterId, encounter.campaignId))
        ) {
          throw new HttpError(409, "That character is no longer in your library");
        }

        const state = encounterReducer(encounter.state, action);

        // The reducer returns the same object when an action doesn't apply.
        if (state === encounter.state) {
          return toResponse(encounter, access);
        }

        // Before the combatants: deleting a character locks them in that order too.
        if (access.role === "player") {
          await saveOwnCharacter(client, encounter.campaignId, access.characterId, action);
        }

        const version = await saveEncounterChanges(client, encounter.id, encounter.state, state);
        return toResponse({ ...encounter, version, state }, access);
      });

      // Not awaited: whoever made the change shouldn't wait for everyone else's update.
      void live.refresh(request.params.id);
      return response;
    }
  );

  app.patch(
    "/encounters/:id",
    { schema: { params: idParams, body: renameBody } },
    async (request, reply) => {
      const { id } = request.params;

      if (!(await renameEncounter(pool, getUser(request).id, id, request.body.name))) {
        throw notFound("Encounter");
      }

      void live.refresh(id);
      return reply.code(204).send();
    }
  );

  /** Shows this encounter to the campaign's players, instead of the one they had. */
  app.post(
    "/encounters/:id/go-live",
    { schema: { params: idParams } },
    async (request, reply) => {
      const campaignId = await withTransaction(pool, (client) =>
        setLiveEncounter(client, getUser(request).id, request.params.id)
      );

      if (!campaignId) {
        throw notFound("Encounter");
      }

      live.refreshCampaign(campaignId);
      return reply.code(204).send();
    }
  );

  app.delete("/encounters/:id", { schema: { params: idParams } }, async (request, reply) => {
    const result = await withTransaction(pool, (client) =>
      deleteEncounter(client, getUser(request).id, request.params.id)
    );

    if (result === "notFound") {
      throw notFound("Encounter");
    }

    if (result === "live") {
      throw new HttpError(409, "Your players can see this one. Show them another one first");
    }

    void live.refresh(request.params.id);
    return reply.code(204).send();
  });
}
