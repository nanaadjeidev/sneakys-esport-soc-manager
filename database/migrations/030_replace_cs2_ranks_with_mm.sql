-- Migration: Replace CS2 Premier ranks with Competitive Matchmaking ranks
-- The competitive MM ranks (Silver 1 through Global Elite) are the traditional CS ranks

-- First, delete any trial signups referencing the old CS2 ranks to avoid FK violations
UPDATE TrialSignup SET rank_id = NULL WHERE rank_id IN (
    SELECT rank_id FROM GameRank WHERE game_id = 5
);

-- Delete the old Premier color-based ranks
DELETE FROM GameRank WHERE game_id = 5;

-- Insert the CS2 Competitive Matchmaking ranks (18 ranks + Unranked)
INSERT INTO GameRank (game_id, rank_name, rank_tier, rank_order, icon_url) VALUES
-- Unranked
(5, 'Unranked', NULL, 0, '/images/ranks/cs2/unranked.png'),
-- Silver
(5, 'Silver', '1', 1, '/images/ranks/cs2/silver-1.png'),
(5, 'Silver', '2', 2, '/images/ranks/cs2/silver-2.png'),
(5, 'Silver', '3', 3, '/images/ranks/cs2/silver-3.png'),
(5, 'Silver', '4', 4, '/images/ranks/cs2/silver-4.png'),
(5, 'Silver Elite', NULL, 5, '/images/ranks/cs2/silver-elite.png'),
(5, 'Silver Elite Master', NULL, 6, '/images/ranks/cs2/silver-elite-master.png'),
-- Gold Nova
(5, 'Gold Nova', '1', 7, '/images/ranks/cs2/gold-nova-1.png'),
(5, 'Gold Nova', '2', 8, '/images/ranks/cs2/gold-nova-2.png'),
(5, 'Gold Nova', '3', 9, '/images/ranks/cs2/gold-nova-3.png'),
(5, 'Gold Nova Master', NULL, 10, '/images/ranks/cs2/gold-nova-master.png'),
-- Master Guardian
(5, 'Master Guardian', '1', 11, '/images/ranks/cs2/master-guardian-1.png'),
(5, 'Master Guardian', '2', 12, '/images/ranks/cs2/master-guardian-2.png'),
(5, 'Master Guardian Elite', NULL, 13, '/images/ranks/cs2/master-guardian-elite.png'),
(5, 'Distinguished Master Guardian', NULL, 14, '/images/ranks/cs2/distinguished-master-guardian.png'),
-- Eagle and Above
(5, 'Legendary Eagle', NULL, 15, '/images/ranks/cs2/legendary-eagle.png'),
(5, 'Legendary Eagle Master', NULL, 16, '/images/ranks/cs2/legendary-eagle-master.png'),
(5, 'Supreme Master First Class', NULL, 17, '/images/ranks/cs2/supreme-master-first-class.png'),
(5, 'Global Elite', NULL, 18, '/images/ranks/cs2/global-elite.png')
ON CONFLICT (game_id, rank_name, rank_tier) DO UPDATE SET
    icon_url = EXCLUDED.icon_url,
    rank_order = EXCLUDED.rank_order;
