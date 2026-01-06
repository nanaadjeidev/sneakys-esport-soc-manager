# Scrapers and Generators

**Note:** All scripts in this folder were AI-generated using Claude.

## Scraper Scripts

### Game Character/Hero Scrapers:
- `scrape_overwatch_heroes.py` - Scrapes Overwatch hero icons from Liquipedia
- `scrape_valorant_agents.py` - Scrapes Valorant agent icons from Liquipedia  
- `scrape_league_champions.py` - Scrapes League of Legends champion icons from Riot Data Dragon API
- `scrape_siege_operators.py` - Scrapes Rainbow Six Siege operator icons from Liquipedia
- `scrape_splatoon3_badges.py` - Scrapes Splatoon 3 weapon badge icons from Inkipedia
- `scrape_splatoon3_icons.py` - (Legacy) Scrapes Splatoon 3 icons

## Generator Scripts

- `generate_all_types.py` - Generates TypeScript type definitions for all games
- `generate_dummy_data.py` - Generates dummy player data (30 players per game)
- `generate_ts_weapons.py` - Generates TypeScript types for Splatoon 3 weapons
- `generate_weapon_list.py` - Generates weapon list from scraped data

## Usage

Run scrapers from the project root:
```bash
python3 scrapers/scrape_overwatch_heroes.py
python3 scrapers/generate_all_types.py
```

## Output

- Character/hero data: `data/*.json`
- TypeScript types: `client/src/types/*.ts`
- Player data: `server/data/*_players.json`
- Icons: `images/icons/{game}/`
