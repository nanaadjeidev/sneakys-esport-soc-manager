-- Migration: Add Marvel Rivals competitive rank tiers
-- Date: 2026-04-10
--
-- 23 ranks across 7 named tiers (each with sub-tiers III → I) plus Eternity and One Above All.
-- Icons sourced from eloking.com CDN and stored locally at /images/ranks/marvel_rivals/
-- rank_order: 1 = lowest (Bronze III), 23 = highest (One Above All)

INSERT INTO GameRank (game_id, rank_name, rank_tier, rank_order, icon_url)
SELECT game_id, rank_name, rank_tier, rank_order, icon_url
FROM (VALUES
  -- Bronze (lowest tier)
  ('Bronze',        'III',  1,  '/images/ranks/marvel_rivals/bronze-iii.png'),
  ('Bronze',        'II',   2,  '/images/ranks/marvel_rivals/bronze-ii.png'),
  ('Bronze',        'I',    3,  '/images/ranks/marvel_rivals/bronze-i.png'),
  -- Silver
  ('Silver',        'III',  4,  '/images/ranks/marvel_rivals/silver-iii.png'),
  ('Silver',        'II',   5,  '/images/ranks/marvel_rivals/silver-ii.png'),
  ('Silver',        'I',    6,  '/images/ranks/marvel_rivals/silver-i.png'),
  -- Gold
  ('Gold',          'III',  7,  '/images/ranks/marvel_rivals/gold-iii.png'),
  ('Gold',          'II',   8,  '/images/ranks/marvel_rivals/gold-ii.png'),
  ('Gold',          'I',    9,  '/images/ranks/marvel_rivals/gold-i.png'),
  -- Platinum
  ('Platinum',      'III',  10, '/images/ranks/marvel_rivals/platinum-iii.png'),
  ('Platinum',      'II',   11, '/images/ranks/marvel_rivals/platinum-ii.png'),
  ('Platinum',      'I',    12, '/images/ranks/marvel_rivals/platinum-i.png'),
  -- Diamond
  ('Diamond',       'III',  13, '/images/ranks/marvel_rivals/diamond-iii.png'),
  ('Diamond',       'II',   14, '/images/ranks/marvel_rivals/diamond-ii.png'),
  ('Diamond',       'I',    15, '/images/ranks/marvel_rivals/diamond-i.png'),
  -- Grandmaster
  ('Grandmaster',   'III',  16, '/images/ranks/marvel_rivals/grandmaster-iii.png'),
  ('Grandmaster',   'II',   17, '/images/ranks/marvel_rivals/grandmaster-ii.png'),
  ('Grandmaster',   'I',    18, '/images/ranks/marvel_rivals/grandmaster-i.png'),
  -- Celestial
  ('Celestial',     'III',  19, '/images/ranks/marvel_rivals/celestial-iii.png'),
  ('Celestial',     'II',   20, '/images/ranks/marvel_rivals/celestial-ii.png'),
  ('Celestial',     'I',    21, '/images/ranks/marvel_rivals/celestial-i.png'),
  -- Top tiers (no sub-tiers)
  ('Eternity',      NULL,   22, '/images/ranks/marvel_rivals/eternity.png'),
  ('One Above All', NULL,   23, '/images/ranks/marvel_rivals/one-above-all.png')
) AS r(rank_name, rank_tier, rank_order, icon_url)
CROSS JOIN (SELECT game_id FROM Game WHERE game_name = 'Marvel Rivals') AS g
ON CONFLICT (game_id, rank_name, rank_tier) DO NOTHING;
