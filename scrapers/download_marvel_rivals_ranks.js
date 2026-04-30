#!/usr/bin/env node
/**
 * Downloads Marvel Rivals competitive rank badge images.
 * Source: eloking.com rank icon CDN (indices 1–23)
 * Run once to populate images/ranks/marvel_rivals/
 */
import https from 'https';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUTPUT_DIR = path.join(__dirname, '../images/ranks/marvel_rivals');

// Map CDN index → local filename
// Ordering: Bronze III (lowest) → One Above All (highest)
// III = lowest sub-tier, I = highest sub-tier (matching in-game Roman numeral convention)
const RANKS = [
  { index: 1,  file: 'bronze-iii.png' },
  { index: 2,  file: 'bronze-ii.png' },
  { index: 3,  file: 'bronze-i.png' },
  { index: 4,  file: 'silver-iii.png' },
  { index: 5,  file: 'silver-ii.png' },
  { index: 6,  file: 'silver-i.png' },
  { index: 7,  file: 'gold-iii.png' },
  { index: 8,  file: 'gold-ii.png' },
  { index: 9,  file: 'gold-i.png' },
  { index: 10, file: 'platinum-iii.png' },
  { index: 11, file: 'platinum-ii.png' },
  { index: 12, file: 'platinum-i.png' },
  { index: 13, file: 'diamond-iii.png' },
  { index: 14, file: 'diamond-ii.png' },
  { index: 15, file: 'diamond-i.png' },
  { index: 16, file: 'grandmaster-iii.png' },
  { index: 17, file: 'grandmaster-ii.png' },
  { index: 18, file: 'grandmaster-i.png' },
  { index: 19, file: 'celestial-iii.png' },
  { index: 20, file: 'celestial-ii.png' },
  { index: 21, file: 'celestial-i.png' },
  { index: 22, file: 'eternity.png' },
  { index: 23, file: 'one-above-all.png' },
];

const BASE_URL = 'https://eloking.com/img/icons/marvel-rivals/ranks/matchmaking';

function download(url, dest) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(dest);
    const client = url.startsWith('https') ? https : http;
    const req = client.get(url, (res) => {
      if (res.statusCode === 301 || res.statusCode === 302) {
        file.close();
        fs.unlinkSync(dest);
        return download(res.headers.location, dest).then(resolve).catch(reject);
      }
      if (res.statusCode !== 200) {
        file.close();
        fs.unlinkSync(dest);
        return reject(new Error(`HTTP ${res.statusCode} for ${url}`));
      }
      res.pipe(file);
      file.on('finish', () => { file.close(); resolve(); });
    });
    req.on('error', (err) => {
      if (fs.existsSync(dest)) fs.unlinkSync(dest);
      reject(err);
    });
  });
}

async function main() {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  console.log(`Downloading ${RANKS.length} Marvel Rivals rank icons to ${OUTPUT_DIR}\n`);

  let ok = 0;
  let fail = 0;

  for (const rank of RANKS) {
    const dest = path.join(OUTPUT_DIR, rank.file);
    if (fs.existsSync(dest)) {
      console.log(`  skip  ${rank.file} (already exists)`);
      ok++;
      continue;
    }
    const url = `${BASE_URL}/${rank.index}@2x.png`;
    try {
      await download(url, dest);
      console.log(`  ok    ${rank.file}`);
      ok++;
    } catch (err) {
      console.error(`  FAIL  ${rank.file} (index ${rank.index}) — ${err.message}`);
      fail++;
    }
    await new Promise(r => setTimeout(r, 100));
  }

  console.log(`\nDone: ${ok} downloaded, ${fail} failed.`);
  if (fail > 0) {
    console.log('Re-run to retry failed downloads.');
    process.exit(1);
  }
}

main().catch(console.error);
