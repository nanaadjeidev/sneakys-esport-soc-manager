-- Add Top 500 rank for Overwatch 2 (above Champion)
-- Top 500 doesn't have tiers, it's a single rank

INSERT INTO GameRank (game_id, rank_name, rank_tier, rank_order, icon_url)
VALUES (2, 'Top 500', NULL, 41, '/images/ranks/overwatch2/top-500.png')
ON CONFLICT (game_id, rank_name, rank_tier) DO NOTHING;
