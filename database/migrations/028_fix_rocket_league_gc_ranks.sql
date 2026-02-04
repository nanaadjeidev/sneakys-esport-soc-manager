-- Migration: Fix Rocket League Grand Champion ranks
-- Change tier format from Roman numerals to numbers (1, 2, 3)

-- Delete old GC ranks and re-insert with numeric tiers
DELETE FROM GameRank WHERE game_id = 7 AND rank_name = 'Grand Champion';

INSERT INTO GameRank (game_id, rank_name, rank_tier, rank_order, icon_url) VALUES
(7, 'Grand Champion', '1', 19, 'https://trackercdn.com/cdn/tracker.gg/rocket-league/ranks/s4-19.png'),
(7, 'Grand Champion', '2', 20, 'https://trackercdn.com/cdn/tracker.gg/rocket-league/ranks/s4-20.png'),
(7, 'Grand Champion', '3', 21, 'https://trackercdn.com/cdn/tracker.gg/rocket-league/ranks/s4-21.png')
ON CONFLICT (game_id, rank_name, rank_tier) DO UPDATE SET icon_url = EXCLUDED.icon_url, rank_order = EXCLUDED.rank_order;

-- Also update Champion ranks to use numeric tiers for consistency
DELETE FROM GameRank WHERE game_id = 7 AND rank_name = 'Champion';

INSERT INTO GameRank (game_id, rank_name, rank_tier, rank_order, icon_url) VALUES
(7, 'Champion', '1', 16, 'https://trackercdn.com/cdn/tracker.gg/rocket-league/ranks/s4-16.png'),
(7, 'Champion', '2', 17, 'https://trackercdn.com/cdn/tracker.gg/rocket-league/ranks/s4-17.png'),
(7, 'Champion', '3', 18, 'https://trackercdn.com/cdn/tracker.gg/rocket-league/ranks/s4-18.png')
ON CONFLICT (game_id, rank_name, rank_tier) DO UPDATE SET icon_url = EXCLUDED.icon_url, rank_order = EXCLUDED.rank_order;

-- Update other RL ranks to use numeric tiers
UPDATE GameRank SET rank_tier = '1' WHERE game_id = 7 AND rank_tier = 'I';
UPDATE GameRank SET rank_tier = '2' WHERE game_id = 7 AND rank_tier = 'II';
UPDATE GameRank SET rank_tier = '3' WHERE game_id = 7 AND rank_tier = 'III';
