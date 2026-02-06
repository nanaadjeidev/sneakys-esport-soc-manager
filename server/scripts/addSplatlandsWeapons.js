/**
 * Script to add Splatlands Collection weapons to Splatoon 3
 * and download their badge images from Inkipedia
 */

import pg from 'pg';
const { Pool } = pg;
import https from 'https';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Database connection
const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager'
});

// All 30 Splatlands Collection weapons
// badgeName is the exact name used in the badge filename (S3_Badge_{badgeName}_5.png)
const splatlandsWeapons = [
  // Barazushi (15 weapons)
  { name: 'Splash-o-matic GCK-O', badgeName: 'Splash-o-matic_GCK-O' },
  { name: 'Splattershot Pro FRZ-N', badgeName: 'Splattershot_Pro_FRZ-N' },
  { name: 'Jet Squelcher COB-R', badgeName: 'Jet_Squelcher_COB-R' },
  { name: 'H-3 Nozzlenose VIP-R', badgeName: 'H-3_Nozzlenose_VIP-R' },
  { name: 'Carbon Roller ANG-L', badgeName: 'Carbon_Roller_ANG-L' },
  { name: 'Splat Charger CAM-O', badgeName: 'Splat_Charger_CAM-O' },
  { name: 'Splatterscope CAM-O', badgeName: 'Splatterscope_CAM-O' },
  { name: 'Tri-Slosher ASH-N', badgeName: 'Tri-Slosher_ASH-N' },
  { name: 'Mini Splatling RTL-R', badgeName: 'Mini_Splatling_RTL-R' },
  { name: 'Dapple Dualies NOC-T', badgeName: 'Dapple_Dualies_NOC-T' },
  { name: 'Tenta Brella CRE-M', badgeName: 'Tenta_Brella_CRE-M' },
  { name: 'Rapid Blaster Pro WNT-R', badgeName: 'Rapid_Blaster_Pro_WNT-R' },
  { name: 'Painbrush BRN-Z', badgeName: 'Painbrush_BRN-Z' },
  { name: 'REEF-LUX 450 MIL-K', badgeName: 'REEF-LUX_450_MIL-K' },
  { name: 'Splatana Wiper RUS-T', badgeName: 'Splatana_Wiper_RUS-T' },

  // Emberz (15 weapons)
  { name: 'Colorz Aerospray', badgeName: 'Colorz_Aerospray' },
  { name: 'Glamorz Splattershot', badgeName: 'Glamorz_Splattershot' },
  { name: 'Clawz .96 Gal', badgeName: 'Clawz_.96_Gal' },
  { name: 'Glitterz L-3 Nozzlenose', badgeName: 'Glitterz_L-3_Nozzlenose' },
  { name: 'Starz Dynamo Roller', badgeName: 'Starz_Dynamo_Roller' },
  { name: 'Planetz Big Swig Roller', badgeName: 'Planetz_Big_Swig_Roller' },
  { name: 'Hornz Dread Wringer', badgeName: 'Hornz_Dread_Wringer' },
  { name: 'Torrentz Hydra Splatling', badgeName: 'Torrentz_Hydra_Splatling' },
  { name: 'Twinklez Splat Dualies', badgeName: 'Twinklez_Splat_Dualies' },
  { name: 'Hoofz Dualie Squelchers', badgeName: 'Hoofz_Dualie_Squelchers' },
  { name: 'Patternz Undercover Brella', badgeName: 'Patternz_Undercover_Brella' },
  { name: 'Gleamz Blaster', badgeName: 'Gleamz_Blaster' },
  { name: 'Cometz Octobrush', badgeName: 'Cometz_Octobrush' },
  { name: 'Bulbz Tri-Stringer', badgeName: 'Bulbz_Tri-Stringer' },
  { name: 'Stickerz Splatana Stamper', badgeName: 'Stickerz_Splatana_Stamper' },
];

// Create directory for images
const imagesDir = path.join(__dirname, '../../client/public/images/characters/splatoon3');
if (!fs.existsSync(imagesDir)) {
  fs.mkdirSync(imagesDir, { recursive: true });
}

// Fetch badge image URL from wiki file page
// Badge files are named like: S3_Badge_Splash-o-matic_GCK-O_5.png (5 = star level)
async function getBadgeUrlFromWiki(badgeName, starLevel = 5) {
  return new Promise((resolve, reject) => {
    const filename = `S3_Badge_${badgeName}_${starLevel}.png`;
    const filePageUrl = `https://splatoonwiki.org/wiki/File:${encodeURIComponent(filename)}`;

    https.get(filePageUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        // Look for the full-resolution image URL
        const pattern = new RegExp(`https://cdn\\.wikimg\\.net/en/splatoonwiki/images/[a-f0-9]/[a-f0-9]{2}/${filename.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
        const match = data.match(pattern);
        if (match) {
          resolve(match[0]);
        } else {
          // Try without https
          const altPattern = new RegExp(`//cdn\\.wikimg\\.net/en/splatoonwiki/images/[a-f0-9]/[a-f0-9]{2}/${filename.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
          const altMatch = data.match(altPattern);
          if (altMatch) {
            resolve('https:' + altMatch[0]);
          } else {
            reject(new Error(`Could not find badge image URL for ${badgeName}`));
          }
        }
      });
    }).on('error', reject);
  });
}

// Download image
async function downloadImage(url, filename) {
  return new Promise((resolve, reject) => {
    const filePath = path.join(imagesDir, filename);

    // Skip if already exists
    if (fs.existsSync(filePath)) {
      console.log(`  Skipping ${filename} (already exists)`);
      resolve(filePath);
      return;
    }

    const file = fs.createWriteStream(filePath);
    https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, (response) => {
      if (response.statusCode === 301 || response.statusCode === 302) {
        // Follow redirect
        https.get(response.headers.location, { headers: { 'User-Agent': 'Mozilla/5.0' } }, (res) => {
          res.pipe(file);
          file.on('finish', () => {
            file.close();
            resolve(filePath);
          });
        }).on('error', reject);
      } else {
        response.pipe(file);
        file.on('finish', () => {
          file.close();
          resolve(filePath);
        });
      }
    }).on('error', reject);
  });
}

async function main() {
  try {
    console.log('Adding Splatlands Collection weapons to Splatoon 3...\n');

    // Get Splatoon 3 game ID
    const gameResult = await pool.query(
      "SELECT game_id FROM Game WHERE game_name = 'Splatoon 3'"
    );

    if (gameResult.rows.length === 0) {
      throw new Error('Splatoon 3 not found in database');
    }

    const gameId = gameResult.rows[0].game_id;
    console.log(`Splatoon 3 game_id: ${gameId}\n`);

    let added = 0;
    let skipped = 0;
    let errors = 0;

    for (const weapon of splatlandsWeapons) {
      console.log(`Processing: ${weapon.name}`);

      // Check if weapon already exists
      const existsResult = await pool.query(
        'SELECT character_id FROM GameCharacter WHERE game_id = $1 AND character_name = $2',
        [gameId, weapon.name]
      );

      if (existsResult.rows.length > 0) {
        console.log(`  Skipping (already exists)`);
        skipped++;
        continue;
      }

      try {
        const baseFilename = weapon.badgeName.toLowerCase().replace(/[^a-z0-9]/g, '_');

        // Get and download regular badge (4-star)
        const regularBadgeUrl = await getBadgeUrlFromWiki(weapon.badgeName, 4);
        console.log(`  Found 4-star badge: ${regularBadgeUrl}`);
        const regularFilename = `${baseFilename}_badge.png`;
        await downloadImage(regularBadgeUrl, regularFilename);
        console.log(`  Downloaded: ${regularFilename}`);

        // Small delay between requests
        await new Promise(r => setTimeout(r, 300));

        // Get and download main badge (10-star) for mains display
        const mainBadgeUrl = await getBadgeUrlFromWiki(weapon.badgeName, 10);
        console.log(`  Found 10-star badge: ${mainBadgeUrl}`);
        const mainFilename = `${baseFilename}_badge_main.png`;
        await downloadImage(mainBadgeUrl, mainFilename);
        console.log(`  Downloaded: ${mainFilename}`);

        // Insert into database with both icon_url and icon_main_url
        const iconUrl = `/images/characters/splatoon3/${regularFilename}`;
        const iconMainUrl = `/images/characters/splatoon3/${mainFilename}`;
        await pool.query(
          'INSERT INTO GameCharacter (game_id, character_name, character_type, icon_url, icon_main_url) VALUES ($1, $2, $3, $4, $5)',
          [gameId, weapon.name, 'Weapon', iconUrl, iconMainUrl]
        );
        console.log(`  Added to database with both icons`);
        added++;

        // Small delay to be nice to the wiki server
        await new Promise(r => setTimeout(r, 500));

      } catch (err) {
        console.log(`  ERROR: ${err.message}`);
        errors++;
      }
    }

    console.log('\n========================================');
    console.log(`Added: ${added}`);
    console.log(`Skipped: ${skipped}`);
    console.log(`Errors: ${errors}`);
    console.log('========================================');

  } catch (error) {
    console.error('Fatal error:', error);
  } finally {
    await pool.end();
  }
}

main();
