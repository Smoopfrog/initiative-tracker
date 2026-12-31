import { randomUUID } from "node:crypto";
import {
  combatantFromCharacter,
  encounterReducer,
  type CampaignSettings,
  type Character,
} from "@initiative/shared";
import { findCharacter, isOwnCharacter } from "../characters/characterRepository";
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
  liveEncounterId: string | null;
  settings: CampaignSettings;
}

/** The campaign, if this player may bring characters into it. Throws if not. */
async function findOpenCampaign(
  db: Queryable,
  userId: string,
  campaignId: string
): Promise<JoinedCampaign> {
  const { rows } = await db.query<JoinedCampaign>(
    `SELECT p.live_encounter_id AS "liveEncounterId", ${SETTINGS} AS settings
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
 * Sets who a player plays. Their own character comes into the live encounter
 * too; adding someone from the party is up to them or the DM. Must run in a
 * transaction, so it's both or neither.
 */
export async function chooseCharacter(
  db: Queryable,
  userId: string,
  campaignId: string,
  characterId: string | null
) {
  if (!characterId || !(await isOwnCharacter(db, userId, characterId))) {
    if (!(await setPlayedCharacter(db, campaignId, userId, characterId))) {
      throw notFound("Character");
    }

    return;
  }

  const campaign = await findOpenCampaign(db, userId, campaignId);
  // First, because everything else locks the encounter before other tables too.
  const live = await openLiveEncounter(db, userId, campaign);

  if (!(await setPlayedCharacter(db, campaignId, userId, characterId))) {
    throw new HttpError(409, "Your DM is using that character as an NPC right now");
  }

  const character = await findCharacter(db, characterId);

  if (live && character) {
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
