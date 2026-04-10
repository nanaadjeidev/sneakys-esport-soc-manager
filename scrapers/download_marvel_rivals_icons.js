#!/usr/bin/env node
/**
 * Downloads Marvel Rivals hero portrait images from the official website.
 * Run once to populate server/public/images/icons/marvel_rivals/
 */
import https from 'https';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUTPUT_DIR = path.join(__dirname, '../server/public/images/icons/marvel_rivals');

const HEROES = [
  { id: 'white_fox',        url: 'https://r.res.easebar.com/pic/20260320/fee6b610-5bc8-4a73-92e0-5d56d983c260.png' },
  { id: 'elsa_bloodstone',  url: 'https://r.res.easebar.com/pic/20260213/76cb7d5d-e120-496e-acb8-bbd4af0e3313.png' },
  { id: 'deadpool',         url: 'https://r.res.easebar.com/pic/20260116/2d6d1d2b-281f-4efd-b252-d792a11fce98.png' },
  { id: 'rogue',            url: 'https://r.res.easebar.com/pic/20251212/f443e1cb-5605-4c4e-8d29-24078699d479.png' },
  { id: 'gambit',           url: 'https://r.res.easebar.com/pic/20251115/32d9260c-ff1b-45b3-b95e-9e6864aa75f4.png' },
  { id: 'daredevil',        url: 'https://r.res.easebar.com/pic/20251010/620b1cc1-a00d-4ba3-9867-a7093bc500c6.png' },
  { id: 'angela',           url: 'https://r.res.easebar.com/pic/20250912/cf044a85-7bec-4bc1-8a32-6fcd06c25480.png' },
  { id: 'blade',            url: 'https://r.res.easebar.com/pic/20250808/8c35438e-3359-4ad9-8d49-2e1c6a29d463.png' },
  { id: 'phoenix',          url: 'https://r.res.easebar.com/pic/20250711/e3658f05-e1f0-451d-902f-12ed100caa3e.png' },
  { id: 'ultron',           url: 'https://r.res.easebar.com/pic/20250529/3644db29-a6d9-4497-ba00-0b834aa66a63.png' },
  { id: 'emma_frost',       url: 'https://r.res.easebar.com/pic/20250408/f625b9b9-e844-4ccf-b98e-eaff91818258.png' },
  { id: 'the_thing',        url: 'https://r.res.easebar.com/pic/20250220/48b05dd6-4ddf-431a-b517-ff7634940528.png' },
  { id: 'human_torch',      url: 'https://r.res.easebar.com/pic/20250220/697bbc3d-7e84-429a-90ee-c01edc8280ce.png' },
  { id: 'invisible_woman',  url: 'https://r.res.easebar.com/pic/20250109/671bff2d-a31c-4b54-872d-a74669db3c80.png' },
  { id: 'mister_fantastic', url: 'https://r.res.easebar.com/pic/20250109/65590c45-16ea-44f3-a508-c80a9f5547b9.png' },
  { id: 'squirrel_girl',    url: 'https://r.res.easebar.com/pic/20241201/4bb60bec-2314-4ffd-8698-574c00bc16cc.png' },
  { id: 'black_widow',      url: 'https://r.res.easebar.com/pic/20241204/f8f32a42-a17a-482c-8da0-cfe273b7da77.png' },
  { id: 'wolverine',        url: 'https://r.res.easebar.com/pic/20241204/6decb3c7-c852-4d5e-811c-a932e3bfc4a8.png' },
  { id: 'cloak_and_dagger', url: 'https://r.res.easebar.com/pic/20241204/6fe1a0c6-8d0f-4674-872a-f7b54f0dd901.png' },
  { id: 'iron_fist',        url: 'https://r.res.easebar.com/pic/20241201/b68a9250-009e-424e-9a76-413d6e7ac70d.png' },
  { id: 'psylocke',         url: 'https://r.res.easebar.com/pic/20241127/74061285-68c2-4095-8ead-32f88791f9c2.png' },
  { id: 'hawkeye',          url: 'https://www.marvelrivals.com/pc/gw/5da825b19a6a/heros/head_27.png' },
  { id: 'iron_man',         url: 'https://www.marvelrivals.com/pc/gw/5da825b19a6a/heros/head_6.png' },
  { id: 'moon_knight',      url: 'https://www.marvelrivals.com/pc/gw/5da825b19a6a/heros/head_26.png' },
  { id: 'namor',            url: 'https://www.marvelrivals.com/pc/gw/5da825b19a6a/heros/head_20.png' },
  { id: 'star_lord',        url: 'https://www.marvelrivals.com/pc/gw/5da825b19a6a/heros/head_16.png' },
  { id: 'scarlet_witch',    url: 'https://www.marvelrivals.com/pc/gw/5da825b19a6a/heros/head_15.png' },
  { id: 'winter_soldier',   url: 'https://www.marvelrivals.com/pc/gw/5da825b19a6a/heros/head_25.png' },
  { id: 'magik',            url: 'https://www.marvelrivals.com/pc/gw/5da825b19a6a/heros/head_12.png' },
  { id: 'spider_man',       url: 'https://www.marvelrivals.com/pc/gw/5da825b19a6a/heros/head_13.png' },
  { id: 'black_panther',    url: 'https://www.marvelrivals.com/pc/gw/5da825b19a6a/heros/head_1.png' },
  { id: 'hela',             url: 'https://www.marvelrivals.com/pc/gw/5da825b19a6a/heros/head_5.png' },
  { id: 'storm',            url: 'https://www.marvelrivals.com/pc/gw/5da825b19a6a/heros/head_17.png' },
  { id: 'hulk',             url: 'https://www.marvelrivals.com/pc/gw/5da825b19a6a/heros/head_19.png' },
  { id: 'jeff_the_land_shark', url: 'https://www.marvelrivals.com/pc/gw/5da825b19a6a/heros/head_23.png' },
  { id: 'the_punisher',     url: 'https://www.marvelrivals.com/pc/gw/5da825b19a6a/heros/head_4.png' },
  { id: 'luna_snow',        url: 'https://www.marvelrivals.com/pc/gw/5da825b19a6a/heros/head_18.png' },
  { id: 'adam_warlock',     url: 'https://www.marvelrivals.com/pc/gw/5da825b19a6a/heros/head_21.png' },
  { id: 'rocket_raccoon',   url: 'https://www.marvelrivals.com/pc/gw/5da825b19a6a/heros/head_8.png' },
  { id: 'loki',             url: 'https://www.marvelrivals.com/pc/gw/5da825b19a6a/heros/head_7.png' },
  { id: 'mantis',           url: 'https://www.marvelrivals.com/pc/gw/5da825b19a6a/heros/head_9.png' },
  { id: 'peni_parker',      url: 'https://www.marvelrivals.com/pc/gw/5da825b19a6a/heros/head_10.png' },
  { id: 'thor',             url: 'https://www.marvelrivals.com/pc/gw/5da825b19a6a/heros/head_22.png' },
  { id: 'magneto',          url: 'https://www.marvelrivals.com/pc/gw/5da825b19a6a/heros/head_11.png' },
  { id: 'venom',            url: 'https://www.marvelrivals.com/pc/gw/5da825b19a6a/heros/head_14.png' },
  { id: 'groot',            url: 'https://www.marvelrivals.com/pc/gw/5da825b19a6a/heros/head_3.png' },
  { id: 'captain_america',  url: 'https://www.marvelrivals.com/pc/gw/5da825b19a6a/heros/head_24.png' },
  { id: 'doctor_strange',   url: 'https://www.marvelrivals.com/pc/gw/5da825b19a6a/heros/head_2.png' },
];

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
    req.on('error', (err) => { fs.unlinkSync(dest); reject(err); });
  });
}

async function main() {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  console.log(`Downloading ${HEROES.length} Marvel Rivals hero portraits...\n`);

  let ok = 0;
  let fail = 0;

  for (const hero of HEROES) {
    const dest = path.join(OUTPUT_DIR, `${hero.id}.png`);
    if (fs.existsSync(dest)) {
      console.log(`  skip  ${hero.id}.png (already exists)`);
      ok++;
      continue;
    }
    try {
      await download(hero.url, dest);
      console.log(`  ok    ${hero.id}.png`);
      ok++;
    } catch (err) {
      console.error(`  FAIL  ${hero.id}.png — ${err.message}`);
      fail++;
    }
    // Small delay to be polite to the CDN
    await new Promise(r => setTimeout(r, 150));
  }

  console.log(`\nDone: ${ok} downloaded, ${fail} failed.`);
}

main().catch(console.error);
