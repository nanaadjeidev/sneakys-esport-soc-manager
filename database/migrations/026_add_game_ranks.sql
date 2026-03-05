-- Add Game Ranks Table
-- Stores rank tiers for each game with icons

CREATE TABLE IF NOT EXISTS GameRank (
    rank_id SERIAL PRIMARY KEY,
    game_id INTEGER NOT NULL REFERENCES Game(game_id) ON DELETE CASCADE,
    rank_name VARCHAR(100) NOT NULL,
    rank_tier VARCHAR(50),  -- e.g., "1", "2", "3" or "I", "II", "III", "IV"
    rank_order INTEGER NOT NULL,  -- For sorting (higher = better)
    icon_url TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_game_rank UNIQUE(game_id, rank_name, rank_tier)
);

CREATE INDEX IF NOT EXISTS idx_gamerank_game ON GameRank(game_id);
CREATE INDEX IF NOT EXISTS idx_gamerank_order ON GameRank(game_id, rank_order);

-- Add rank_id to TrialSignup
ALTER TABLE TrialSignup ADD COLUMN IF NOT EXISTS rank_id INTEGER REFERENCES GameRank(rank_id);
CREATE INDEX IF NOT EXISTS idx_trialsignup_rank ON TrialSignup(rank_id) WHERE rank_id IS NOT NULL;

COMMENT ON TABLE GameRank IS 'Competitive ranks for each game';
COMMENT ON COLUMN GameRank.rank_order IS 'Numeric order for sorting - higher numbers = higher ranks';

-- ============================================================================
-- VALORANT RANKS (game_id = 3)
-- ============================================================================
INSERT INTO GameRank (game_id, rank_name, rank_tier, rank_order, icon_url) VALUES
-- Iron
(3, 'Iron', '1', 1, 'https://trackercdn.com/cdn/tracker.gg/valorant/icons/tiersv2/3.png'),
(3, 'Iron', '2', 2, 'https://trackercdn.com/cdn/tracker.gg/valorant/icons/tiersv2/4.png'),
(3, 'Iron', '3', 3, 'https://trackercdn.com/cdn/tracker.gg/valorant/icons/tiersv2/5.png'),
-- Bronze
(3, 'Bronze', '1', 4, 'https://trackercdn.com/cdn/tracker.gg/valorant/icons/tiersv2/6.png'),
(3, 'Bronze', '2', 5, 'https://trackercdn.com/cdn/tracker.gg/valorant/icons/tiersv2/7.png'),
(3, 'Bronze', '3', 6, 'https://trackercdn.com/cdn/tracker.gg/valorant/icons/tiersv2/8.png'),
-- Silver
(3, 'Silver', '1', 7, 'https://trackercdn.com/cdn/tracker.gg/valorant/icons/tiersv2/9.png'),
(3, 'Silver', '2', 8, 'https://trackercdn.com/cdn/tracker.gg/valorant/icons/tiersv2/10.png'),
(3, 'Silver', '3', 9, 'https://trackercdn.com/cdn/tracker.gg/valorant/icons/tiersv2/11.png'),
-- Gold
(3, 'Gold', '1', 10, 'https://trackercdn.com/cdn/tracker.gg/valorant/icons/tiersv2/12.png'),
(3, 'Gold', '2', 11, 'https://trackercdn.com/cdn/tracker.gg/valorant/icons/tiersv2/13.png'),
(3, 'Gold', '3', 12, 'https://trackercdn.com/cdn/tracker.gg/valorant/icons/tiersv2/14.png'),
-- Platinum
(3, 'Platinum', '1', 13, 'https://trackercdn.com/cdn/tracker.gg/valorant/icons/tiersv2/15.png'),
(3, 'Platinum', '2', 14, 'https://trackercdn.com/cdn/tracker.gg/valorant/icons/tiersv2/16.png'),
(3, 'Platinum', '3', 15, 'https://trackercdn.com/cdn/tracker.gg/valorant/icons/tiersv2/17.png'),
-- Diamond
(3, 'Diamond', '1', 16, 'https://trackercdn.com/cdn/tracker.gg/valorant/icons/tiersv2/18.png'),
(3, 'Diamond', '2', 17, 'https://trackercdn.com/cdn/tracker.gg/valorant/icons/tiersv2/19.png'),
(3, 'Diamond', '3', 18, 'https://trackercdn.com/cdn/tracker.gg/valorant/icons/tiersv2/20.png'),
-- Ascendant
(3, 'Ascendant', '1', 19, 'https://trackercdn.com/cdn/tracker.gg/valorant/icons/tiersv2/21.png'),
(3, 'Ascendant', '2', 20, 'https://trackercdn.com/cdn/tracker.gg/valorant/icons/tiersv2/22.png'),
(3, 'Ascendant', '3', 21, 'https://trackercdn.com/cdn/tracker.gg/valorant/icons/tiersv2/23.png'),
-- Immortal
(3, 'Immortal', '1', 22, 'https://trackercdn.com/cdn/tracker.gg/valorant/icons/tiersv2/24.png'),
(3, 'Immortal', '2', 23, 'https://trackercdn.com/cdn/tracker.gg/valorant/icons/tiersv2/25.png'),
(3, 'Immortal', '3', 24, 'https://trackercdn.com/cdn/tracker.gg/valorant/icons/tiersv2/26.png'),
-- Radiant
(3, 'Radiant', NULL, 25, 'https://trackercdn.com/cdn/tracker.gg/valorant/icons/tiersv2/27.png')
ON CONFLICT (game_id, rank_name, rank_tier) DO UPDATE SET icon_url = EXCLUDED.icon_url;

-- ============================================================================
-- OVERWATCH 2 RANKS (game_id = 2)
-- ============================================================================
INSERT INTO GameRank (game_id, rank_name, rank_tier, rank_order, icon_url) VALUES
-- Bronze
(2, 'Bronze', '5', 1, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/3/33/Badge_1_Bronze.png'),
(2, 'Bronze', '4', 2, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/3/33/Badge_1_Bronze.png'),
(2, 'Bronze', '3', 3, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/3/33/Badge_1_Bronze.png'),
(2, 'Bronze', '2', 4, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/3/33/Badge_1_Bronze.png'),
(2, 'Bronze', '1', 5, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/3/33/Badge_1_Bronze.png'),
-- Silver
(2, 'Silver', '5', 6, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/8/87/Badge_2_Silver.png'),
(2, 'Silver', '4', 7, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/8/87/Badge_2_Silver.png'),
(2, 'Silver', '3', 8, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/8/87/Badge_2_Silver.png'),
(2, 'Silver', '2', 9, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/8/87/Badge_2_Silver.png'),
(2, 'Silver', '1', 10, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/8/87/Badge_2_Silver.png'),
-- Gold
(2, 'Gold', '5', 11, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/4/43/Badge_3_Gold.png'),
(2, 'Gold', '4', 12, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/4/43/Badge_3_Gold.png'),
(2, 'Gold', '3', 13, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/4/43/Badge_3_Gold.png'),
(2, 'Gold', '2', 14, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/4/43/Badge_3_Gold.png'),
(2, 'Gold', '1', 15, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/4/43/Badge_3_Gold.png'),
-- Platinum
(2, 'Platinum', '5', 16, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/f/fd/Badge_4_Platinum.png'),
(2, 'Platinum', '4', 17, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/f/fd/Badge_4_Platinum.png'),
(2, 'Platinum', '3', 18, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/f/fd/Badge_4_Platinum.png'),
(2, 'Platinum', '2', 19, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/f/fd/Badge_4_Platinum.png'),
(2, 'Platinum', '1', 20, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/f/fd/Badge_4_Platinum.png'),
-- Diamond
(2, 'Diamond', '5', 21, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/2/22/Badge_5_Diamond.png'),
(2, 'Diamond', '4', 22, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/2/22/Badge_5_Diamond.png'),
(2, 'Diamond', '3', 23, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/2/22/Badge_5_Diamond.png'),
(2, 'Diamond', '2', 24, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/2/22/Badge_5_Diamond.png'),
(2, 'Diamond', '1', 25, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/2/22/Badge_5_Diamond.png'),
-- Master
(2, 'Master', '5', 26, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/6/60/Badge_6_Master.png'),
(2, 'Master', '4', 27, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/6/60/Badge_6_Master.png'),
(2, 'Master', '3', 28, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/6/60/Badge_6_Master.png'),
(2, 'Master', '2', 29, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/6/60/Badge_6_Master.png'),
(2, 'Master', '1', 30, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/6/60/Badge_6_Master.png'),
-- Grandmaster
(2, 'Grandmaster', '5', 31, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/f/fc/Badge_7_Grandmaster.png'),
(2, 'Grandmaster', '4', 32, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/f/fc/Badge_7_Grandmaster.png'),
(2, 'Grandmaster', '3', 33, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/f/fc/Badge_7_Grandmaster.png'),
(2, 'Grandmaster', '2', 34, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/f/fc/Badge_7_Grandmaster.png'),
(2, 'Grandmaster', '1', 35, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/f/fc/Badge_7_Grandmaster.png'),
-- Champion
(2, 'Champion', '5', 36, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/6/69/Badge_8_Champion.png'),
(2, 'Champion', '4', 37, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/6/69/Badge_8_Champion.png'),
(2, 'Champion', '3', 38, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/6/69/Badge_8_Champion.png'),
(2, 'Champion', '2', 39, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/6/69/Badge_8_Champion.png'),
(2, 'Champion', '1', 40, 'https://static.wikia.nocookie.net/overwatch_gamepedia/images/6/69/Badge_8_Champion.png')
ON CONFLICT (game_id, rank_name, rank_tier) DO UPDATE SET icon_url = EXCLUDED.icon_url;

-- ============================================================================
-- LEAGUE OF LEGENDS RANKS (game_id = 4)
-- ============================================================================
INSERT INTO GameRank (game_id, rank_name, rank_tier, rank_order, icon_url) VALUES
-- Iron
(4, 'Iron', 'IV', 1, 'https://static.wikia.nocookie.net/leagueoflegends/images/f/f8/Season_2023_-_Iron.png'),
(4, 'Iron', 'III', 2, 'https://static.wikia.nocookie.net/leagueoflegends/images/f/f8/Season_2023_-_Iron.png'),
(4, 'Iron', 'II', 3, 'https://static.wikia.nocookie.net/leagueoflegends/images/f/f8/Season_2023_-_Iron.png'),
(4, 'Iron', 'I', 4, 'https://static.wikia.nocookie.net/leagueoflegends/images/f/f8/Season_2023_-_Iron.png'),
-- Bronze
(4, 'Bronze', 'IV', 5, 'https://static.wikia.nocookie.net/leagueoflegends/images/c/cb/Season_2023_-_Bronze.png'),
(4, 'Bronze', 'III', 6, 'https://static.wikia.nocookie.net/leagueoflegends/images/c/cb/Season_2023_-_Bronze.png'),
(4, 'Bronze', 'II', 7, 'https://static.wikia.nocookie.net/leagueoflegends/images/c/cb/Season_2023_-_Bronze.png'),
(4, 'Bronze', 'I', 8, 'https://static.wikia.nocookie.net/leagueoflegends/images/c/cb/Season_2023_-_Bronze.png'),
-- Silver
(4, 'Silver', 'IV', 9, 'https://static.wikia.nocookie.net/leagueoflegends/images/c/c4/Season_2023_-_Silver.png'),
(4, 'Silver', 'III', 10, 'https://static.wikia.nocookie.net/leagueoflegends/images/c/c4/Season_2023_-_Silver.png'),
(4, 'Silver', 'II', 11, 'https://static.wikia.nocookie.net/leagueoflegends/images/c/c4/Season_2023_-_Silver.png'),
(4, 'Silver', 'I', 12, 'https://static.wikia.nocookie.net/leagueoflegends/images/c/c4/Season_2023_-_Silver.png'),
-- Gold
(4, 'Gold', 'IV', 13, 'https://static.wikia.nocookie.net/leagueoflegends/images/7/78/Season_2023_-_Gold.png'),
(4, 'Gold', 'III', 14, 'https://static.wikia.nocookie.net/leagueoflegends/images/7/78/Season_2023_-_Gold.png'),
(4, 'Gold', 'II', 15, 'https://static.wikia.nocookie.net/leagueoflegends/images/7/78/Season_2023_-_Gold.png'),
(4, 'Gold', 'I', 16, 'https://static.wikia.nocookie.net/leagueoflegends/images/7/78/Season_2023_-_Gold.png'),
-- Platinum
(4, 'Platinum', 'IV', 17, 'https://static.wikia.nocookie.net/leagueoflegends/images/b/bd/Season_2023_-_Platinum.png'),
(4, 'Platinum', 'III', 18, 'https://static.wikia.nocookie.net/leagueoflegends/images/b/bd/Season_2023_-_Platinum.png'),
(4, 'Platinum', 'II', 19, 'https://static.wikia.nocookie.net/leagueoflegends/images/b/bd/Season_2023_-_Platinum.png'),
(4, 'Platinum', 'I', 20, 'https://static.wikia.nocookie.net/leagueoflegends/images/b/bd/Season_2023_-_Platinum.png'),
-- Emerald
(4, 'Emerald', 'IV', 21, 'https://static.wikia.nocookie.net/leagueoflegends/images/4/4b/Season_2023_-_Emerald.png'),
(4, 'Emerald', 'III', 22, 'https://static.wikia.nocookie.net/leagueoflegends/images/4/4b/Season_2023_-_Emerald.png'),
(4, 'Emerald', 'II', 23, 'https://static.wikia.nocookie.net/leagueoflegends/images/4/4b/Season_2023_-_Emerald.png'),
(4, 'Emerald', 'I', 24, 'https://static.wikia.nocookie.net/leagueoflegends/images/4/4b/Season_2023_-_Emerald.png'),
-- Diamond
(4, 'Diamond', 'IV', 25, 'https://static.wikia.nocookie.net/leagueoflegends/images/3/37/Season_2023_-_Diamond.png'),
(4, 'Diamond', 'III', 26, 'https://static.wikia.nocookie.net/leagueoflegends/images/3/37/Season_2023_-_Diamond.png'),
(4, 'Diamond', 'II', 27, 'https://static.wikia.nocookie.net/leagueoflegends/images/3/37/Season_2023_-_Diamond.png'),
(4, 'Diamond', 'I', 28, 'https://static.wikia.nocookie.net/leagueoflegends/images/3/37/Season_2023_-_Diamond.png'),
-- Master
(4, 'Master', NULL, 29, 'https://static.wikia.nocookie.net/leagueoflegends/images/d/d5/Season_2023_-_Master.png'),
-- Grandmaster
(4, 'Grandmaster', NULL, 30, 'https://static.wikia.nocookie.net/leagueoflegends/images/6/64/Season_2023_-_Grandmaster.png'),
-- Challenger
(4, 'Challenger', NULL, 31, 'https://static.wikia.nocookie.net/leagueoflegends/images/5/5f/Season_2023_-_Challenger.png')
ON CONFLICT (game_id, rank_name, rank_tier) DO UPDATE SET icon_url = EXCLUDED.icon_url;

-- ============================================================================
-- ROCKET LEAGUE RANKS (game_id = 7)
-- ============================================================================
INSERT INTO GameRank (game_id, rank_name, rank_tier, rank_order, icon_url) VALUES
-- Unranked
(7, 'Unranked', NULL, 0, 'https://trackercdn.com/cdn/tracker.gg/rocket-league/ranks/s4-0.png'),
-- Bronze
(7, 'Bronze', 'I', 1, 'https://trackercdn.com/cdn/tracker.gg/rocket-league/ranks/s4-1.png'),
(7, 'Bronze', 'II', 2, 'https://trackercdn.com/cdn/tracker.gg/rocket-league/ranks/s4-2.png'),
(7, 'Bronze', 'III', 3, 'https://trackercdn.com/cdn/tracker.gg/rocket-league/ranks/s4-3.png'),
-- Silver
(7, 'Silver', 'I', 4, 'https://trackercdn.com/cdn/tracker.gg/rocket-league/ranks/s4-4.png'),
(7, 'Silver', 'II', 5, 'https://trackercdn.com/cdn/tracker.gg/rocket-league/ranks/s4-5.png'),
(7, 'Silver', 'III', 6, 'https://trackercdn.com/cdn/tracker.gg/rocket-league/ranks/s4-6.png'),
-- Gold
(7, 'Gold', 'I', 7, 'https://trackercdn.com/cdn/tracker.gg/rocket-league/ranks/s4-7.png'),
(7, 'Gold', 'II', 8, 'https://trackercdn.com/cdn/tracker.gg/rocket-league/ranks/s4-8.png'),
(7, 'Gold', 'III', 9, 'https://trackercdn.com/cdn/tracker.gg/rocket-league/ranks/s4-9.png'),
-- Platinum
(7, 'Platinum', 'I', 10, 'https://trackercdn.com/cdn/tracker.gg/rocket-league/ranks/s4-10.png'),
(7, 'Platinum', 'II', 11, 'https://trackercdn.com/cdn/tracker.gg/rocket-league/ranks/s4-11.png'),
(7, 'Platinum', 'III', 12, 'https://trackercdn.com/cdn/tracker.gg/rocket-league/ranks/s4-12.png'),
-- Diamond
(7, 'Diamond', 'I', 13, 'https://trackercdn.com/cdn/tracker.gg/rocket-league/ranks/s4-13.png'),
(7, 'Diamond', 'II', 14, 'https://trackercdn.com/cdn/tracker.gg/rocket-league/ranks/s4-14.png'),
(7, 'Diamond', 'III', 15, 'https://trackercdn.com/cdn/tracker.gg/rocket-league/ranks/s4-15.png'),
-- Champion
(7, 'Champion', 'I', 16, 'https://trackercdn.com/cdn/tracker.gg/rocket-league/ranks/s4-16.png'),
(7, 'Champion', 'II', 17, 'https://trackercdn.com/cdn/tracker.gg/rocket-league/ranks/s4-17.png'),
(7, 'Champion', 'III', 18, 'https://trackercdn.com/cdn/tracker.gg/rocket-league/ranks/s4-18.png'),
-- Grand Champion
(7, 'Grand Champion', 'I', 19, 'https://trackercdn.com/cdn/tracker.gg/rocket-league/ranks/s4-19.png'),
(7, 'Grand Champion', 'II', 20, 'https://trackercdn.com/cdn/tracker.gg/rocket-league/ranks/s4-20.png'),
(7, 'Grand Champion', 'III', 21, 'https://trackercdn.com/cdn/tracker.gg/rocket-league/ranks/s4-21.png'),
-- Supersonic Legend
(7, 'Supersonic Legend', NULL, 22, 'https://trackercdn.com/cdn/tracker.gg/rocket-league/ranks/s4-22.png')
ON CONFLICT (game_id, rank_name, rank_tier) DO UPDATE SET icon_url = EXCLUDED.icon_url;

-- ============================================================================
-- COUNTER-STRIKE 2 RANKS (game_id = 5) - Premier Rating System
-- ============================================================================
INSERT INTO GameRank (game_id, rank_name, rank_tier, rank_order, icon_url) VALUES
-- CS Rating tiers (simplified)
(5, 'Grey', NULL, 1, 'https://static.wikia.nocookie.net/counterstrike/images/5/52/Cs2_Premier_00000.png'),
(5, 'Light Blue', NULL, 2, 'https://static.wikia.nocookie.net/counterstrike/images/2/27/Cs2_Premier_04999.png'),
(5, 'Blue', NULL, 3, 'https://static.wikia.nocookie.net/counterstrike/images/e/e2/Cs2_Premier_09999.png'),
(5, 'Purple', NULL, 4, 'https://static.wikia.nocookie.net/counterstrike/images/c/c0/Cs2_Premier_14999.png'),
(5, 'Pink', NULL, 5, 'https://static.wikia.nocookie.net/counterstrike/images/8/8a/Cs2_Premier_19999.png'),
(5, 'Red', NULL, 6, 'https://static.wikia.nocookie.net/counterstrike/images/5/5c/Cs2_Premier_24999.png'),
(5, 'Orange', NULL, 7, 'https://static.wikia.nocookie.net/counterstrike/images/b/b2/Cs2_Premier_29999.png'),
(5, 'Yellow', NULL, 8, 'https://static.wikia.nocookie.net/counterstrike/images/3/3e/Cs2_Premier_30000.png')
ON CONFLICT (game_id, rank_name, rank_tier) DO UPDATE SET icon_url = EXCLUDED.icon_url;

-- ============================================================================
-- RAINBOW SIX SIEGE RANKS (game_id = 6)
-- ============================================================================
INSERT INTO GameRank (game_id, rank_name, rank_tier, rank_order, icon_url) VALUES
-- Copper
(6, 'Copper', 'V', 1, 'https://staticctf.ubisoft.com/J3yJr34U2pZ2Ieem48Dwy9uqj5PNUQTn/5CK2HGnJqCp6XEdJt0IXGD/6f63e00001c6020b38d124440b6fe968/r6s-rank-copper-05.png'),
(6, 'Copper', 'IV', 2, 'https://staticctf.ubisoft.com/J3yJr34U2pZ2Ieem48Dwy9uqj5PNUQTn/3tApLc62uJJCzCOPKSHwdy/3c7c0c7b4f8d3b0f0b0b0b0b0b0b0b0b/r6s-rank-copper-04.png'),
(6, 'Copper', 'III', 3, 'https://staticctf.ubisoft.com/J3yJr34U2pZ2Ieem48Dwy9uqj5PNUQTn/3tApLc62uJJCzCOPKSHwdy/r6s-rank-copper-03.png'),
(6, 'Copper', 'II', 4, 'https://staticctf.ubisoft.com/J3yJr34U2pZ2Ieem48Dwy9uqj5PNUQTn/r6s-rank-copper-02.png'),
(6, 'Copper', 'I', 5, 'https://staticctf.ubisoft.com/J3yJr34U2pZ2Ieem48Dwy9uqj5PNUQTn/r6s-rank-copper-01.png'),
-- Bronze
(6, 'Bronze', 'V', 6, 'https://staticctf.ubisoft.com/J3yJr34U2pZ2Ieem48Dwy9uqj5PNUQTn/r6s-rank-bronze-05.png'),
(6, 'Bronze', 'IV', 7, 'https://staticctf.ubisoft.com/J3yJr34U2pZ2Ieem48Dwy9uqj5PNUQTn/r6s-rank-bronze-04.png'),
(6, 'Bronze', 'III', 8, 'https://staticctf.ubisoft.com/J3yJr34U2pZ2Ieem48Dwy9uqj5PNUQTn/r6s-rank-bronze-03.png'),
(6, 'Bronze', 'II', 9, 'https://staticctf.ubisoft.com/J3yJr34U2pZ2Ieem48Dwy9uqj5PNUQTn/r6s-rank-bronze-02.png'),
(6, 'Bronze', 'I', 10, 'https://staticctf.ubisoft.com/J3yJr34U2pZ2Ieem48Dwy9uqj5PNUQTn/r6s-rank-bronze-01.png'),
-- Silver
(6, 'Silver', 'V', 11, 'https://staticctf.ubisoft.com/J3yJr34U2pZ2Ieem48Dwy9uqj5PNUQTn/r6s-rank-silver-05.png'),
(6, 'Silver', 'IV', 12, 'https://staticctf.ubisoft.com/J3yJr34U2pZ2Ieem48Dwy9uqj5PNUQTn/r6s-rank-silver-04.png'),
(6, 'Silver', 'III', 13, 'https://staticctf.ubisoft.com/J3yJr34U2pZ2Ieem48Dwy9uqj5PNUQTn/r6s-rank-silver-03.png'),
(6, 'Silver', 'II', 14, 'https://staticctf.ubisoft.com/J3yJr34U2pZ2Ieem48Dwy9uqj5PNUQTn/r6s-rank-silver-02.png'),
(6, 'Silver', 'I', 15, 'https://staticctf.ubisoft.com/J3yJr34U2pZ2Ieem48Dwy9uqj5PNUQTn/r6s-rank-silver-01.png'),
-- Gold
(6, 'Gold', 'V', 16, 'https://staticctf.ubisoft.com/J3yJr34U2pZ2Ieem48Dwy9uqj5PNUQTn/r6s-rank-gold-05.png'),
(6, 'Gold', 'IV', 17, 'https://staticctf.ubisoft.com/J3yJr34U2pZ2Ieem48Dwy9uqj5PNUQTn/r6s-rank-gold-04.png'),
(6, 'Gold', 'III', 18, 'https://staticctf.ubisoft.com/J3yJr34U2pZ2Ieem48Dwy9uqj5PNUQTn/r6s-rank-gold-03.png'),
(6, 'Gold', 'II', 19, 'https://staticctf.ubisoft.com/J3yJr34U2pZ2Ieem48Dwy9uqj5PNUQTn/r6s-rank-gold-02.png'),
(6, 'Gold', 'I', 20, 'https://staticctf.ubisoft.com/J3yJr34U2pZ2Ieem48Dwy9uqj5PNUQTn/r6s-rank-gold-01.png'),
-- Platinum
(6, 'Platinum', 'V', 21, 'https://staticctf.ubisoft.com/J3yJr34U2pZ2Ieem48Dwy9uqj5PNUQTn/r6s-rank-platinum-05.png'),
(6, 'Platinum', 'IV', 22, 'https://staticctf.ubisoft.com/J3yJr34U2pZ2Ieem48Dwy9uqj5PNUQTn/r6s-rank-platinum-04.png'),
(6, 'Platinum', 'III', 23, 'https://staticctf.ubisoft.com/J3yJr34U2pZ2Ieem48Dwy9uqj5PNUQTn/r6s-rank-platinum-03.png'),
(6, 'Platinum', 'II', 24, 'https://staticctf.ubisoft.com/J3yJr34U2pZ2Ieem48Dwy9uqj5PNUQTn/r6s-rank-platinum-02.png'),
(6, 'Platinum', 'I', 25, 'https://staticctf.ubisoft.com/J3yJr34U2pZ2Ieem48Dwy9uqj5PNUQTn/r6s-rank-platinum-01.png'),
-- Emerald
(6, 'Emerald', 'V', 26, 'https://staticctf.ubisoft.com/J3yJr34U2pZ2Ieem48Dwy9uqj5PNUQTn/r6s-rank-emerald-05.png'),
(6, 'Emerald', 'IV', 27, 'https://staticctf.ubisoft.com/J3yJr34U2pZ2Ieem48Dwy9uqj5PNUQTn/r6s-rank-emerald-04.png'),
(6, 'Emerald', 'III', 28, 'https://staticctf.ubisoft.com/J3yJr34U2pZ2Ieem48Dwy9uqj5PNUQTn/r6s-rank-emerald-03.png'),
(6, 'Emerald', 'II', 29, 'https://staticctf.ubisoft.com/J3yJr34U2pZ2Ieem48Dwy9uqj5PNUQTn/r6s-rank-emerald-02.png'),
(6, 'Emerald', 'I', 30, 'https://staticctf.ubisoft.com/J3yJr34U2pZ2Ieem48Dwy9uqj5PNUQTn/r6s-rank-emerald-01.png'),
-- Diamond
(6, 'Diamond', 'V', 31, 'https://staticctf.ubisoft.com/J3yJr34U2pZ2Ieem48Dwy9uqj5PNUQTn/r6s-rank-diamond-05.png'),
(6, 'Diamond', 'IV', 32, 'https://staticctf.ubisoft.com/J3yJr34U2pZ2Ieem48Dwy9uqj5PNUQTn/r6s-rank-diamond-04.png'),
(6, 'Diamond', 'III', 33, 'https://staticctf.ubisoft.com/J3yJr34U2pZ2Ieem48Dwy9uqj5PNUQTn/r6s-rank-diamond-03.png'),
(6, 'Diamond', 'II', 34, 'https://staticctf.ubisoft.com/J3yJr34U2pZ2Ieem48Dwy9uqj5PNUQTn/r6s-rank-diamond-02.png'),
(6, 'Diamond', 'I', 35, 'https://staticctf.ubisoft.com/J3yJr34U2pZ2Ieem48Dwy9uqj5PNUQTn/r6s-rank-diamond-01.png'),
-- Champion
(6, 'Champion', NULL, 36, 'https://staticctf.ubisoft.com/J3yJr34U2pZ2Ieem48Dwy9uqj5PNUQTn/r6s-rank-champion.png')
ON CONFLICT (game_id, rank_name, rank_tier) DO UPDATE SET icon_url = EXCLUDED.icon_url;

-- ============================================================================
-- SPLATOON 3 RANKS (game_id = 1) - Anarchy Battle
-- ============================================================================
INSERT INTO GameRank (game_id, rank_name, rank_tier, rank_order, icon_url) VALUES
(1, 'C-', NULL, 1, 'https://cdn.wikimg.net/en/splatoonwiki/images/5/5d/S3_icon_C-.png'),
(1, 'C', NULL, 2, 'https://cdn.wikimg.net/en/splatoonwiki/images/c/c8/S3_icon_C.png'),
(1, 'C+', NULL, 3, 'https://cdn.wikimg.net/en/splatoonwiki/images/5/54/S3_icon_C%2B.png'),
(1, 'B-', NULL, 4, 'https://cdn.wikimg.net/en/splatoonwiki/images/6/6a/S3_icon_B-.png'),
(1, 'B', NULL, 5, 'https://cdn.wikimg.net/en/splatoonwiki/images/1/1c/S3_icon_B.png'),
(1, 'B+', NULL, 6, 'https://cdn.wikimg.net/en/splatoonwiki/images/d/da/S3_icon_B%2B.png'),
(1, 'A-', NULL, 7, 'https://cdn.wikimg.net/en/splatoonwiki/images/5/5f/S3_icon_A-.png'),
(1, 'A', NULL, 8, 'https://cdn.wikimg.net/en/splatoonwiki/images/7/7d/S3_icon_A.png'),
(1, 'A+', NULL, 9, 'https://cdn.wikimg.net/en/splatoonwiki/images/5/5d/S3_icon_A%2B.png'),
(1, 'S', NULL, 10, 'https://cdn.wikimg.net/en/splatoonwiki/images/f/fa/S3_icon_S.png'),
(1, 'S+', '0', 11, 'https://cdn.wikimg.net/en/splatoonwiki/images/e/e4/S3_icon_S%2B.png'),
(1, 'S+', '10', 12, 'https://cdn.wikimg.net/en/splatoonwiki/images/e/e4/S3_icon_S%2B.png'),
(1, 'S+', '20', 13, 'https://cdn.wikimg.net/en/splatoonwiki/images/e/e4/S3_icon_S%2B.png'),
(1, 'S+', '30', 14, 'https://cdn.wikimg.net/en/splatoonwiki/images/e/e4/S3_icon_S%2B.png'),
(1, 'S+', '40', 15, 'https://cdn.wikimg.net/en/splatoonwiki/images/e/e4/S3_icon_S%2B.png'),
(1, 'S+', '50', 16, 'https://cdn.wikimg.net/en/splatoonwiki/images/e/e4/S3_icon_S%2B.png'),
(1, 'X', NULL, 17, 'https://cdn.wikimg.net/en/splatoonwiki/images/a/a8/S3_icon_X.png')
ON CONFLICT (game_id, rank_name, rank_tier) DO UPDATE SET icon_url = EXCLUDED.icon_url;
