import { randomUUID } from "node:crypto";
import {
  combatantFromCharacter,
  encounterReducer,
  type CampaignSettings,
  type Character,
} from "@initiative/shared";
import { findCharacter, insertCharacter } from "../characters/characterRepository";
import type { Queryable } from "../db";
import {
  loadEncounter,
  saveEncounterChanges,
  type OpenedEncounter,
} from "../encounters/encounterRepository";
import { HttpError, notFound } from "../errors";
import { SETTINGS } from "./campaignRepository";
import { setPlayedCharacter } from "./sharingRepository";

interface JoinedCampaign {
  ownerId: string;
  liveEncounterId: string | null;
  settings: CampaignSettings;
}

/** The campaign, if this player may add characters to it. Throws if not. */
async function findOpenCampaign(
  db: Queryable,
  userId: string,
  campaignId: string
): Promise<JoinedCampaign> {
  const { rows } = await db.query<JoinedCampaign>(
    `SELECT p.owner_id AS "ownerId", p.live_encounter_id AS "liveEncounterId", ${SETTINGS} AS settings
     FROM campaigns p
     JOIN campaign_members m ON m.campaign_id = p.id
     WHERE p.id = $1 AND m.user_id = $2`,
    [campaignId, userId]
  );
  const campaign = rows[0];

  if (!campaign) {
    throw notFound("Campaign");
  }

  if (!campaign.settings.playersEditStats) {
    throw new HttpError(403, "Your DM adds the characters in this campaign");
  }

  return campaign;
}

/** Locks the encounter players see now. Null if there isn't one. */
async function openLiveEncounter(
  db: Queryable,
  userId: string,
  { liveEncounterId }: JoinedCampaign
): Promise<OpenedEncounter | null> {
  if (!liveEncounterId) {
    return null;
  }

  const opened = await loadEncounter(db, userId, liveEncounterId, "UPDATE");

  if (!opened) {
    throw new HttpError(409, "Your DM just changed the encounter. Try again");
  }

  return opened;
}

/** Does nothing if they're in it already, so it's safe to retry. */
async function addToEncounter(
  db: Queryable,
  { encounter: { id, state } }: OpenedEncounter,
  character: Character
) {
  if (state.combatants.some((c) => c.characterId === character.id)) {
    return;
  }

  const combatant = combatantFromCharacter(character, randomUUID());
  await saveEncounterChanges(
    db,
    id,
    state,
    encounterReducer(state, { type: "addCombatant", combatant })
  );
}

/**
 * Makes a character for a player: in the DM's party, played by them, and in the
 * fight. Must run in a transaction, so it's all of that or nothing.
 */
export async function createOwnCharacter(
  db: Queryable,
  userId: string,
  campaignId: string,
  character: Character
) {
  const campaign = await findOpenCampaign(db, userId, campaignId);
  // First, because everything else locks the encounter before other tables too.
  const live = await openLiveEncounter(db, userId, campaign);

  // A retry of one that did get through.
  if (live?.access.role === "player" && live.access.characterId === character.id) {
    return;
  }

  if (!(await insertCharacter(db, campaign.ownerId, character, campaignId))) {
    throw new HttpError(409, "A character with that id already exists");
  }

  // Fails if the DM removed them a moment ago.
  if (!(await setPlayedCharacter(db, campaignId, userId, character.id))) {
    throw notFound("Campaign");
  }

  if (live) {
    await addToEncounter(db, live, character);
  }
}

/** Puts the character a player picked into the fight. Must run in a transaction. */
export async function joinFight(db: Queryable, userId: string, campaignId: string) {
  const live = await openLiveEncounter(db, userId, await findOpenCampaign(db, userId, campaignId));

  if (!live) {
    throw new HttpError(409, "Your DM hasn't started an encounter yet");
  }

  const { access } = live;
  const character =
    access.role === "player" && access.characterId
      ? await findCharacter(db, access.characterId)
      : null;

  if (!character) {
    throw new HttpError(409, "Pick your character first");
  }

  await addToEncounter(db, live, character);
}
