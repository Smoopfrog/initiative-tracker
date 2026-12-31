/** What a DM can choose for a campaign. The API applies them, so hidden things never reach a player. */
export interface CampaignSettings {
  /** Players see a bar for a monster's HP, without the numbers. */
  monsterHealthBars: boolean;
  /** Players see a monster's conditions. */
  monsterConditions: boolean;
  /** Players see the HP numbers of the rest of the party, not only their own. */
  partyHp: boolean;
  /** Players can create characters, add theirs to the fight, and change its name and stats. */
  playersEditStats: boolean;
  /** Monsters at 0 HP don't get a turn. */
  skipDownedMonsters: boolean;
}

export const defaultCampaignSettings: CampaignSettings = {
  monsterHealthBars: false,
  monsterConditions: true,
  partyHp: true,
  playersEditStats: true,
  skipDownedMonsters: true,
};
