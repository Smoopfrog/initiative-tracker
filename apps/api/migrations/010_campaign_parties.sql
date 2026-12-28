-- Each campaign has its own party, so two groups' characters don't mix. NPCs
-- have no campaign: the DM can use them in all of theirs.
ALTER TABLE characters
  ADD COLUMN campaign_id uuid REFERENCES campaigns (id) ON DELETE CASCADE;

-- Someone who saved a party but never opened an encounter has no campaign yet.
INSERT INTO campaigns (id, owner_id, name)
SELECT gen_random_uuid(), u.id, u.username || '''s campaign'
FROM users u
WHERE EXISTS (SELECT 1 FROM characters c WHERE c.owner_id = u.id AND c.kind = 'pc')
  AND NOT EXISTS (SELECT 1 FROM campaigns p WHERE p.owner_id = u.id);

-- A character goes to the campaign where someone plays it, or else the first one.
UPDATE characters c
SET campaign_id = COALESCE(
  (SELECT m.campaign_id
   FROM campaign_members m
   JOIN campaigns p ON p.id = m.campaign_id
   WHERE m.character_id = c.id AND p.owner_id = c.owner_id
   ORDER BY m.joined_at, m.campaign_id
   LIMIT 1),
  (SELECT p.id FROM campaigns p WHERE p.owner_id = c.owner_id ORDER BY p.created_at, p.id LIMIT 1)
)
WHERE c.kind = 'pc';

-- One played in two campaigns can only be in one of them now.
UPDATE campaign_members m SET character_id = NULL
FROM characters c
WHERE c.id = m.character_id AND c.campaign_id <> m.campaign_id;

ALTER TABLE characters
  ADD CONSTRAINT only_party_in_campaign CHECK ((kind = 'pc') = (campaign_id IS NOT NULL));

CREATE INDEX characters_campaign_id ON characters (campaign_id);
