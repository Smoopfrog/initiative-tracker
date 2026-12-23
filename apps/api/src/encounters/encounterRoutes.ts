import { randomUUID } from "node:crypto";
import {
  canPlayerDo,
  encounterReducer,
  initialEncounterState,
  toPlayerView,
  type EncounterAction,
  type EncounterState,
  type PlayerEncounterState,
} from "@initiative/shared";
import { z } from "zod";
import type { App } from "../app";
import { getUser } from "../auth/requireUser";
import { ownsCharacter } from "../characters/characterRepository";
import { withTransaction, type Pool } from "../db";
import { HttpError, notFound } from "../errors";
import { idParams, nameSchema } from "../schemas";
import type { Access } from "./access";
import { actionSchema } from "./actionSchema";
import {
  deleteEncounter,
  insertEncounter,
  listEncounters,
  listJoinedEncounters,
  loadEncounter,
  recordAction,
  saveEncounterChanges,
  type Encounter,
} from "./encounterRepository";

const createBody = z.object({
  /** As with characters, the app can make its own id. */
  id: z.uuid().optional(),
  name: nameSchema,
});

const actionBody = z.object({
  /** Made by the client, and the same on every retry, so a change is never made twice. */
  actionId: z.uuid(),
  action: actionSchema,
  /**
   * The version the client was looking at. If the encounter has changed since,
   * the action is refused. Send it for actions that two people shouldn't both
   * make, like "next turn" tapped on two phones.
   */
  expectedVersion: z.int().min(1).optional(),
});

/** The party member an action links a combatant to, if it does. */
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

export type EncounterResponse = Omit<Encounter, "state"> &
  (
    | { role: "dm"; state: EncounterState }
    | { role: "player"; characterId: string | null; state: PlayerEncounterState }
  );

/** The only way an encounter leaves the API, so a player never gets a monster's numbers. */
function toResponse(encounter: Encounter, access: Access): EncounterResponse {
  return access.role === "dm"
    ? { ...encounter, ...access }
    : { ...encounter, ...access, state: toPlayerView(encounter.state, access.characterId) };
}

export function encounterRoutes(app: App, pool: Pool) {
  /** `encounters` are the user's own, `joined` the ones they play in. */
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

    if (!(await insertEncounter(pool, getUser(request).id, id, name))) {
      throw new HttpError(409, "An encounter with that id already exists");
    }

    const encounter: Encounter = { id, name, version: 1, state: initialEncounterState };
    return reply.code(201).send(toResponse(encounter, { role: "dm" }));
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
      const { actionId, action, expectedVersion } = request.body;
      const userId = getUser(request).id;

      return withTransaction(pool, async (client) => {
        const opened = await loadEncounter(client, userId, request.params.id, "UPDATE");

        if (!opened) {
          throw notFound("Encounter");
        }

        const { encounter, access } = opened;

        if (
          access.role === "player" &&
          !canPlayerDo(encounter.state, action, access.characterId)
        ) {
          throw new HttpError(403, "You can only change your own character's HP and conditions");
        }

        // A retry of a change that did get through. Checked before the version,
        // which has moved on since. If the action is refused below, this is
        // rolled back with everything else, so it isn't remembered as made.
        if (!(await recordAction(client, encounter.id, actionId))) {
          return toResponse(encounter, access);
        }

        if (expectedVersion !== undefined && expectedVersion !== encounter.version) {
          throw new HttpError(409, "The encounter was changed on another device");
        }

        const characterId = linkedCharacterId(action);

        // Only the DM gets this far with a character, so it must be one of theirs.
        if (characterId && !(await ownsCharacter(client, userId, characterId))) {
          throw new HttpError(409, "That character is no longer in your party");
        }

        const state = encounterReducer(encounter.state, action);

        // The reducer returns the same object when an action doesn't apply.
        if (state === encounter.state) {
          return toResponse(encounter, access);
        }

        const version = await saveEncounterChanges(client, encounter.id, encounter.state, state);
        return toResponse({ ...encounter, version, state }, access);
      });
    }
  );

  app.delete("/encounters/:id", { schema: { params: idParams } }, async (request, reply) => {
    if (!(await deleteEncounter(pool, getUser(request).id, request.params.id))) {
      throw notFound("Encounter");
    }

    return reply.code(204).send();
  });
}
