-- Migration: Add Splatoon 3 Splatlands Collection weapons
-- Date: 2026-02-23

WITH items(name, icon_url, icon_main_url) AS (
  VALUES
('Splash-o-matic GCK-O', '/images/characters/splatoon3/splash_o_matic_gck_o_badge.png', '/images/characters/splatoon3/splash_o_matic_gck_o_badge_main.png'),
('Splattershot Pro FRZ-N', '/images/characters/splatoon3/splattershot_pro_frz_n_badge.png', '/images/characters/splatoon3/splattershot_pro_frz_n_badge_main.png'),
('Jet Squelcher COB-R', '/images/characters/splatoon3/jet_squelcher_cob_r_badge.png', '/images/characters/splatoon3/jet_squelcher_cob_r_badge_main.png'),
('H-3 Nozzlenose VIP-R', '/images/characters/splatoon3/h_3_nozzlenose_vip_r_badge.png', '/images/characters/splatoon3/h_3_nozzlenose_vip_r_badge_main.png'),
('Carbon Roller ANG-L', '/images/characters/splatoon3/carbon_roller_ang_l_badge.png', '/images/characters/splatoon3/carbon_roller_ang_l_badge_main.png'),
('Splat Charger CAM-O', '/images/characters/splatoon3/splat_charger_cam_o_badge.png', '/images/characters/splatoon3/splat_charger_cam_o_badge_main.png'),
('Splatterscope CAM-O', '/images/characters/splatoon3/splatterscope_cam_o_badge.png', '/images/characters/splatoon3/splatterscope_cam_o_badge_main.png'),
('Tri-Slosher ASH-N', '/images/characters/splatoon3/tri_slosher_ash_n_badge.png', '/images/characters/splatoon3/tri_slosher_ash_n_badge_main.png'),
('Mini Splatling RTL-R', '/images/characters/splatoon3/mini_splatling_rtl_r_badge.png', '/images/characters/splatoon3/mini_splatling_rtl_r_badge_main.png'),
('Dapple Dualies NOC-T', '/images/characters/splatoon3/dapple_dualies_noc_t_badge.png', '/images/characters/splatoon3/dapple_dualies_noc_t_badge_main.png'),
('Tenta Brella CRE-M', '/images/characters/splatoon3/tenta_brella_cre_m_badge.png', '/images/characters/splatoon3/tenta_brella_cre_m_badge_main.png'),
('Rapid Blaster Pro WNT-R', '/images/characters/splatoon3/rapid_blaster_pro_wnt_r_badge.png', '/images/characters/splatoon3/rapid_blaster_pro_wnt_r_badge_main.png'),
('Painbrush BRN-Z', '/images/characters/splatoon3/painbrush_brn_z_badge.png', '/images/characters/splatoon3/painbrush_brn_z_badge_main.png'),
('REEF-LUX 450 MIL-K', '/images/characters/splatoon3/reef_lux_450_mil_k_badge.png', '/images/characters/splatoon3/reef_lux_450_mil_k_badge_main.png'),
('Splatana Wiper RUS-T', '/images/characters/splatoon3/splatana_wiper_rus_t_badge.png', '/images/characters/splatoon3/splatana_wiper_rus_t_badge_main.png'),
('Colorz Aerospray', '/images/characters/splatoon3/colorz_aerospray_badge.png', '/images/characters/splatoon3/colorz_aerospray_badge_main.png'),
('Glamorz Splattershot', '/images/characters/splatoon3/glamorz_splattershot_badge.png', '/images/characters/splatoon3/glamorz_splattershot_badge_main.png'),
('Clawz .96 Gal', '/images/characters/splatoon3/clawz__96_gal_badge.png', '/images/characters/splatoon3/clawz__96_gal_badge_main.png'),
('Glitterz L-3 Nozzlenose', '/images/characters/splatoon3/glitterz_l_3_nozzlenose_badge.png', '/images/characters/splatoon3/glitterz_l_3_nozzlenose_badge_main.png'),
('Starz Dynamo Roller', '/images/characters/splatoon3/starz_dynamo_roller_badge.png', '/images/characters/splatoon3/starz_dynamo_roller_badge_main.png'),
('Planetz Big Swig Roller', '/images/characters/splatoon3/planetz_big_swig_roller_badge.png', '/images/characters/splatoon3/planetz_big_swig_roller_badge_main.png'),
('Hornz Dread Wringer', '/images/characters/splatoon3/hornz_dread_wringer_badge.png', '/images/characters/splatoon3/hornz_dread_wringer_badge_main.png'),
('Torrentz Hydra Splatling', '/images/characters/splatoon3/torrentz_hydra_splatling_badge.png', '/images/characters/splatoon3/torrentz_hydra_splatling_badge_main.png'),
('Twinklez Splat Dualies', '/images/characters/splatoon3/twinklez_splat_dualies_badge.png', '/images/characters/splatoon3/twinklez_splat_dualies_badge_main.png'),
('Hoofz Dualie Squelchers', '/images/characters/splatoon3/hoofz_dualie_squelchers_badge.png', '/images/characters/splatoon3/hoofz_dualie_squelchers_badge_main.png'),
('Patternz Undercover Brella', '/images/characters/splatoon3/patternz_undercover_brella_badge.png', '/images/characters/splatoon3/patternz_undercover_brella_badge_main.png'),
('Gleamz Blaster', '/images/characters/splatoon3/gleamz_blaster_badge.png', '/images/characters/splatoon3/gleamz_blaster_badge_main.png'),
('Cometz Octobrush', '/images/characters/splatoon3/cometz_octobrush_badge.png', '/images/characters/splatoon3/cometz_octobrush_badge_main.png'),
('Bulbz Tri-Stringer', '/images/characters/splatoon3/bulbz_tri_stringer_badge.png', '/images/characters/splatoon3/bulbz_tri_stringer_badge_main.png'),
('Stickerz Splatana Stamper', '/images/characters/splatoon3/stickerz_splatana_stamper_badge.png', '/images/characters/splatoon3/stickerz_splatana_stamper_badge_main.png')
),
sp3 AS (
  SELECT game_id FROM game WHERE game_name = 'Splatoon 3'
),
base AS (
  SELECT COALESCE(MAX(display_order), 0) AS max_order
  FROM gamecharacter
  WHERE game_id = (SELECT game_id FROM sp3)
)
INSERT INTO gamecharacter (game_id, character_name, character_type, icon_url, icon_main_url, display_order)
SELECT
  sp3.game_id,
  items.name,
  'Weapon',
  items.icon_url,
  items.icon_main_url,
  base.max_order + ROW_NUMBER() OVER (ORDER BY items.name)
FROM items
CROSS JOIN sp3
CROSS JOIN base
ON CONFLICT ON CONSTRAINT uq_game_character_name DO NOTHING;
