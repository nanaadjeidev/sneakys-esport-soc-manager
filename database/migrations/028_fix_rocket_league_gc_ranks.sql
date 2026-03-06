-- Migration: Fix Rocket League Grand Champion ranks
-- Change tier format from Roman numerals to numbers (1, 2, 3)

-- Remove globally duplicated rank rows (seeded twice) keeping lowest rank_id per group
-- First null out any TrialSignup references to the duplicate (higher-id) rows
UPDATE TrialSignup SET rank_id = NULL
WHERE rank_id IN (
  SELECT rank_id FROM GameRank gr
  WHERE gr.rank_id > (
    SELECT MIN(gr2.rank_id) FROM GameRank gr2
    WHERE gr2.game_id = gr.game_id
      AND gr2.rank_name = gr.rank_name
      AND (gr2.rank_tier = gr.rank_tier OR (gr2.rank_tier IS NULL AND gr.rank_tier IS NULL))
  )
);
DELETE FROM GameRank gr
WHERE gr.rank_id > (
  SELECT MIN(gr2.rank_id) FROM GameRank gr2
  WHERE gr2.game_id = gr.game_id
    AND gr2.rank_name = gr.rank_name
    AND (gr2.rank_tier = gr.rank_tier OR (gr2.rank_tier IS NULL AND gr.rank_tier IS NULL))
);

-- Delete old GC ranks and re-insert with numeric tiers
-- Clear FK references in TrialSignup before deleting
UPDATE TrialSignup SET rank_id = NULL WHERE rank_id IN (SELECT rank_id FROM GameRank WHERE game_id = 7 AND rank_name = 'Grand Champion');
DELETE FROM GameRank WHERE game_id = 7 AND rank_name = 'Grand Champion';

INSERT INTO GameRank (game_id, rank_name, rank_tier, rank_order, icon_url) VALUES
(7, 'Grand Champion', '1', 19, 'https://trackercdn.com/cdn/tracker.gg/rocket-league/ranks/s4-19.png'),
(7, 'Grand Champion', '2', 20, 'https://trackercdn.com/cdn/tracker.gg/rocket-league/ranks/s4-20.png'),
(7, 'Grand Champion', '3', 21, 'https://trackercdn.com/cdn/tracker.gg/rocket-league/ranks/s4-21.png')
ON CONFLICT ON CONSTRAINT uq_game_rank DO UPDATE SET icon_url = EXCLUDED.icon_url, rank_order = EXCLUDED.rank_order;

-- Also update Champion ranks to use numeric tiers for consistency
UPDATE TrialSignup SET rank_id = NULL WHERE rank_id IN (SELECT rank_id FROM GameRank WHERE game_id = 7 AND rank_name = 'Champion');
DELETE FROM GameRank WHERE game_id = 7 AND rank_name = 'Champion';

INSERT INTO GameRank (game_id, rank_name, rank_tier, rank_order, icon_url) VALUES
(7, 'Champion', '1', 16, 'https://trackercdn.com/cdn/tracker.gg/rocket-league/ranks/s4-16.png'),
(7, 'Champion', '2', 17, 'https://trackercdn.com/cdn/tracker.gg/rocket-league/ranks/s4-17.png'),
(7, 'Champion', '3', 18, 'https://trackercdn.com/cdn/tracker.gg/rocket-league/ranks/s4-18.png')
ON CONFLICT ON CONSTRAINT uq_game_rank DO UPDATE SET icon_url = EXCLUDED.icon_url, rank_order = EXCLUDED.rank_order;

-- Remove Roman numeral duplicates for other RL ranks (numeric versions already exist)
UPDATE TrialSignup SET rank_id = NULL WHERE rank_id IN (SELECT rank_id FROM GameRank WHERE game_id = 7 AND rank_tier IN ('I', 'II', 'III'));
DELETE FROM GameRank WHERE game_id = 7 AND rank_tier IN ('I', 'II', 'III');
