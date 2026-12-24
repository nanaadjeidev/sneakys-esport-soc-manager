-- Migration: Update rank icons to use local paths
-- All icons are now stored in /images/ranks/<game>/

-- ============================================================================
-- VALORANT RANKS (game_id = 3)
-- ============================================================================
UPDATE GameRank SET icon_url = '/images/ranks/valorant/iron-1.png' WHERE game_id = 3 AND rank_name = 'Iron' AND rank_tier = '1';
UPDATE GameRank SET icon_url = '/images/ranks/valorant/iron-2.png' WHERE game_id = 3 AND rank_name = 'Iron' AND rank_tier = '2';
UPDATE GameRank SET icon_url = '/images/ranks/valorant/iron-3.png' WHERE game_id = 3 AND rank_name = 'Iron' AND rank_tier = '3';
UPDATE GameRank SET icon_url = '/images/ranks/valorant/bronze-1.png' WHERE game_id = 3 AND rank_name = 'Bronze' AND rank_tier = '1';
UPDATE GameRank SET icon_url = '/images/ranks/valorant/bronze-2.png' WHERE game_id = 3 AND rank_name = 'Bronze' AND rank_tier = '2';
UPDATE GameRank SET icon_url = '/images/ranks/valorant/bronze-3.png' WHERE game_id = 3 AND rank_name = 'Bronze' AND rank_tier = '3';
UPDATE GameRank SET icon_url = '/images/ranks/valorant/silver-1.png' WHERE game_id = 3 AND rank_name = 'Silver' AND rank_tier = '1';
UPDATE GameRank SET icon_url = '/images/ranks/valorant/silver-2.png' WHERE game_id = 3 AND rank_name = 'Silver' AND rank_tier = '2';
UPDATE GameRank SET icon_url = '/images/ranks/valorant/silver-3.png' WHERE game_id = 3 AND rank_name = 'Silver' AND rank_tier = '3';
UPDATE GameRank SET icon_url = '/images/ranks/valorant/gold-1.png' WHERE game_id = 3 AND rank_name = 'Gold' AND rank_tier = '1';
UPDATE GameRank SET icon_url = '/images/ranks/valorant/gold-2.png' WHERE game_id = 3 AND rank_name = 'Gold' AND rank_tier = '2';
UPDATE GameRank SET icon_url = '/images/ranks/valorant/gold-3.png' WHERE game_id = 3 AND rank_name = 'Gold' AND rank_tier = '3';
UPDATE GameRank SET icon_url = '/images/ranks/valorant/platinum-1.png' WHERE game_id = 3 AND rank_name = 'Platinum' AND rank_tier = '1';
UPDATE GameRank SET icon_url = '/images/ranks/valorant/platinum-2.png' WHERE game_id = 3 AND rank_name = 'Platinum' AND rank_tier = '2';
UPDATE GameRank SET icon_url = '/images/ranks/valorant/platinum-3.png' WHERE game_id = 3 AND rank_name = 'Platinum' AND rank_tier = '3';
UPDATE GameRank SET icon_url = '/images/ranks/valorant/diamond-1.png' WHERE game_id = 3 AND rank_name = 'Diamond' AND rank_tier = '1';
UPDATE GameRank SET icon_url = '/images/ranks/valorant/diamond-2.png' WHERE game_id = 3 AND rank_name = 'Diamond' AND rank_tier = '2';
UPDATE GameRank SET icon_url = '/images/ranks/valorant/diamond-3.png' WHERE game_id = 3 AND rank_name = 'Diamond' AND rank_tier = '3';
UPDATE GameRank SET icon_url = '/images/ranks/valorant/ascendant-1.png' WHERE game_id = 3 AND rank_name = 'Ascendant' AND rank_tier = '1';
UPDATE GameRank SET icon_url = '/images/ranks/valorant/ascendant-2.png' WHERE game_id = 3 AND rank_name = 'Ascendant' AND rank_tier = '2';
UPDATE GameRank SET icon_url = '/images/ranks/valorant/ascendant-3.png' WHERE game_id = 3 AND rank_name = 'Ascendant' AND rank_tier = '3';
UPDATE GameRank SET icon_url = '/images/ranks/valorant/immortal-1.png' WHERE game_id = 3 AND rank_name = 'Immortal' AND rank_tier = '1';
UPDATE GameRank SET icon_url = '/images/ranks/valorant/immortal-2.png' WHERE game_id = 3 AND rank_name = 'Immortal' AND rank_tier = '2';
UPDATE GameRank SET icon_url = '/images/ranks/valorant/immortal-3.png' WHERE game_id = 3 AND rank_name = 'Immortal' AND rank_tier = '3';
UPDATE GameRank SET icon_url = '/images/ranks/valorant/radiant.png' WHERE game_id = 3 AND rank_name = 'Radiant';

-- ============================================================================
-- OVERWATCH 2 RANKS (game_id = 2)
-- ============================================================================
UPDATE GameRank SET icon_url = '/images/ranks/overwatch2/bronze.png' WHERE game_id = 2 AND rank_name = 'Bronze';
UPDATE GameRank SET icon_url = '/images/ranks/overwatch2/silver.png' WHERE game_id = 2 AND rank_name = 'Silver';
UPDATE GameRank SET icon_url = '/images/ranks/overwatch2/gold.png' WHERE game_id = 2 AND rank_name = 'Gold';
UPDATE GameRank SET icon_url = '/images/ranks/overwatch2/platinum.png' WHERE game_id = 2 AND rank_name = 'Platinum';
UPDATE GameRank SET icon_url = '/images/ranks/overwatch2/diamond.png' WHERE game_id = 2 AND rank_name = 'Diamond';
UPDATE GameRank SET icon_url = '/images/ranks/overwatch2/master.png' WHERE game_id = 2 AND rank_name = 'Master';
UPDATE GameRank SET icon_url = '/images/ranks/overwatch2/grandmaster.png' WHERE game_id = 2 AND rank_name = 'Grandmaster';
-- Note: Champion uses Top 500 icon (closest available)
UPDATE GameRank SET icon_url = '/images/ranks/overwatch2/top-500.png' WHERE game_id = 2 AND rank_name = 'Champion';

-- ============================================================================
-- LEAGUE OF LEGENDS RANKS (game_id = 4)
-- ============================================================================
UPDATE GameRank SET icon_url = '/images/ranks/lol/iron.png' WHERE game_id = 4 AND rank_name = 'Iron';
UPDATE GameRank SET icon_url = '/images/ranks/lol/bronze.png' WHERE game_id = 4 AND rank_name = 'Bronze';
UPDATE GameRank SET icon_url = '/images/ranks/lol/silver.png' WHERE game_id = 4 AND rank_name = 'Silver';
UPDATE GameRank SET icon_url = '/images/ranks/lol/gold.png' WHERE game_id = 4 AND rank_name = 'Gold';
UPDATE GameRank SET icon_url = '/images/ranks/lol/platinum.png' WHERE game_id = 4 AND rank_name = 'Platinum';
UPDATE GameRank SET icon_url = '/images/ranks/lol/emerald.png' WHERE game_id = 4 AND rank_name = 'Emerald';
UPDATE GameRank SET icon_url = '/images/ranks/lol/diamond.png' WHERE game_id = 4 AND rank_name = 'Diamond';
UPDATE GameRank SET icon_url = '/images/ranks/lol/master.png' WHERE game_id = 4 AND rank_name = 'Master';
UPDATE GameRank SET icon_url = '/images/ranks/lol/grandmaster.png' WHERE game_id = 4 AND rank_name = 'Grandmaster';
UPDATE GameRank SET icon_url = '/images/ranks/lol/challenger.png' WHERE game_id = 4 AND rank_name = 'Challenger';

-- ============================================================================
-- ROCKET LEAGUE RANKS (game_id = 7)
-- ============================================================================
UPDATE GameRank SET icon_url = '/images/ranks/rocket-league/unranked.png' WHERE game_id = 7 AND rank_name = 'Unranked';
UPDATE GameRank SET icon_url = '/images/ranks/rocket-league/bronze-1.png' WHERE game_id = 7 AND rank_name = 'Bronze' AND rank_tier = '1';
UPDATE GameRank SET icon_url = '/images/ranks/rocket-league/bronze-2.png' WHERE game_id = 7 AND rank_name = 'Bronze' AND rank_tier = '2';
UPDATE GameRank SET icon_url = '/images/ranks/rocket-league/bronze-3.png' WHERE game_id = 7 AND rank_name = 'Bronze' AND rank_tier = '3';
UPDATE GameRank SET icon_url = '/images/ranks/rocket-league/silver-1.png' WHERE game_id = 7 AND rank_name = 'Silver' AND rank_tier = '1';
UPDATE GameRank SET icon_url = '/images/ranks/rocket-league/silver-2.png' WHERE game_id = 7 AND rank_name = 'Silver' AND rank_tier = '2';
UPDATE GameRank SET icon_url = '/images/ranks/rocket-league/silver-3.png' WHERE game_id = 7 AND rank_name = 'Silver' AND rank_tier = '3';
UPDATE GameRank SET icon_url = '/images/ranks/rocket-league/gold-1.png' WHERE game_id = 7 AND rank_name = 'Gold' AND rank_tier = '1';
UPDATE GameRank SET icon_url = '/images/ranks/rocket-league/gold-2.png' WHERE game_id = 7 AND rank_name = 'Gold' AND rank_tier = '2';
UPDATE GameRank SET icon_url = '/images/ranks/rocket-league/gold-3.png' WHERE game_id = 7 AND rank_name = 'Gold' AND rank_tier = '3';
UPDATE GameRank SET icon_url = '/images/ranks/rocket-league/platinum-1.png' WHERE game_id = 7 AND rank_name = 'Platinum' AND rank_tier = '1';
UPDATE GameRank SET icon_url = '/images/ranks/rocket-league/platinum-2.png' WHERE game_id = 7 AND rank_name = 'Platinum' AND rank_tier = '2';
UPDATE GameRank SET icon_url = '/images/ranks/rocket-league/platinum-3.png' WHERE game_id = 7 AND rank_name = 'Platinum' AND rank_tier = '3';
UPDATE GameRank SET icon_url = '/images/ranks/rocket-league/diamond-1.png' WHERE game_id = 7 AND rank_name = 'Diamond' AND rank_tier = '1';
UPDATE GameRank SET icon_url = '/images/ranks/rocket-league/diamond-2.png' WHERE game_id = 7 AND rank_name = 'Diamond' AND rank_tier = '2';
UPDATE GameRank SET icon_url = '/images/ranks/rocket-league/diamond-3.png' WHERE game_id = 7 AND rank_name = 'Diamond' AND rank_tier = '3';
UPDATE GameRank SET icon_url = '/images/ranks/rocket-league/champion-1.png' WHERE game_id = 7 AND rank_name = 'Champion' AND rank_tier = '1';
UPDATE GameRank SET icon_url = '/images/ranks/rocket-league/champion-2.png' WHERE game_id = 7 AND rank_name = 'Champion' AND rank_tier = '2';
UPDATE GameRank SET icon_url = '/images/ranks/rocket-league/champion-3.png' WHERE game_id = 7 AND rank_name = 'Champion' AND rank_tier = '3';
UPDATE GameRank SET icon_url = '/images/ranks/rocket-league/grand-champion-1.png' WHERE game_id = 7 AND rank_name = 'Grand Champion' AND rank_tier = '1';
UPDATE GameRank SET icon_url = '/images/ranks/rocket-league/grand-champion-2.png' WHERE game_id = 7 AND rank_name = 'Grand Champion' AND rank_tier = '2';
UPDATE GameRank SET icon_url = '/images/ranks/rocket-league/grand-champion-3.png' WHERE game_id = 7 AND rank_name = 'Grand Champion' AND rank_tier = '3';
UPDATE GameRank SET icon_url = '/images/ranks/rocket-league/supersonic-legend.png' WHERE game_id = 7 AND rank_name = 'Supersonic Legend';

-- ============================================================================
-- COUNTER-STRIKE 2 RANKS (game_id = 5)
-- Note: CS2 ranks are replaced with Competitive MM ranks in migration 030
-- ============================================================================

-- ============================================================================
-- RAINBOW SIX SIEGE RANKS (game_id = 6)
-- ============================================================================
UPDATE GameRank SET icon_url = '/images/ranks/r6s/copper.png' WHERE game_id = 6 AND rank_name = 'Copper';
UPDATE GameRank SET icon_url = '/images/ranks/r6s/bronze.png' WHERE game_id = 6 AND rank_name = 'Bronze';
UPDATE GameRank SET icon_url = '/images/ranks/r6s/silver.png' WHERE game_id = 6 AND rank_name = 'Silver';
UPDATE GameRank SET icon_url = '/images/ranks/r6s/gold.png' WHERE game_id = 6 AND rank_name = 'Gold';
UPDATE GameRank SET icon_url = '/images/ranks/r6s/platinum.png' WHERE game_id = 6 AND rank_name = 'Platinum';
UPDATE GameRank SET icon_url = '/images/ranks/r6s/emerald.png' WHERE game_id = 6 AND rank_name = 'Emerald';
UPDATE GameRank SET icon_url = '/images/ranks/r6s/diamond.png' WHERE game_id = 6 AND rank_name = 'Diamond';
UPDATE GameRank SET icon_url = '/images/ranks/r6s/champion.png' WHERE game_id = 6 AND rank_name = 'Champion';

-- ============================================================================
-- SPLATOON 3 RANKS (game_id = 1)
-- Note: Splatoon 3 uses text-based ranks, no icons available
-- ============================================================================
UPDATE GameRank SET icon_url = NULL WHERE game_id = 1;
