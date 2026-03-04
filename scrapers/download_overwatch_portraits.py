#!/usr/bin/env python3
"""
Download Overwatch 2 hero portrait icons (hero select style headshots)
Source: Overwatch Wiki or direct CDN links
"""

import os
import requests
import json
from pathlib import Path

ICONS_DIR = "../images/icons/overwatch"
OUTPUT_JSON = "../data/overwatch_heroes.json"

# Create icons directory
os.makedirs(ICONS_DIR, exist_ok=True)

# Overwatch hero portrait URLs (from Overwatch Fandom Wiki or Blizzard CDN)
# These are the circular portrait headshots used in hero select
HERO_PORTRAITS = {
    # Tank
    "dva": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/6/68/D.Va_portrait.png",
    "doomfist": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/7/79/Doomfist_portrait.png",
    "junker_queen": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/8/8c/Junker_Queen_portrait.png",
    "mauga": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/e/e4/Mauga_portrait.png",
    "orisa": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/3/3c/Orisa_portrait.png",
    "ramattra": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/f/f0/Ramattra_portrait.png",
    "reinhardt": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/a/ab/Reinhardt_portrait.png",
    "roadhog": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/8/8c/Roadhog_portrait.png",
    "sigma": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/9/9d/Sigma_portrait.png",
    "winston": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/0/09/Winston_portrait.png",
    "wrecking_ball": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/8/83/Wrecking_Ball_portrait.png",
    "zarya": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/f/f2/Zarya_portrait.png",

    # Damage
    "ashe": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/1/14/Ashe_portrait.png",
    "bastion": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/1/15/Bastion_portrait.png",
    "cassidy": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/9/9f/Cassidy_portrait.png",
    "echo": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/e/e9/Echo_portrait.png",
    "genji": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/8/8a/Genji_portrait.png",
    "hanzo": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/a/a4/Hanzo_portrait.png",
    "junkrat": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/3/3c/Junkrat_portrait.png",
    "mei": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/4/4e/Mei_portrait.png",
    "pharah": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/4/48/Pharah_portrait.png",
    "reaper": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/9/95/Reaper_portrait.png",
    "sojourn": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/b/b5/Sojourn_portrait.png",
    "soldier_76": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/8/8d/Soldier_76_portrait.png",
    "sombra": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/4/4a/Sombra_portrait.png",
    "symmetra": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/c/c4/Symmetra_portrait.png",
    "torbjorn": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/f/fa/Torbj%C3%B6rn_portrait.png",
    "tracer": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/4/48/Tracer_portrait.png",
    "venture": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/5/5f/Venture_portrait.png",
    "widowmaker": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/3/33/Widowmaker_portrait.png",

    # Support
    "ana": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/3/34/Ana_portrait.png",
    "baptiste": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/f/f1/Baptiste_portrait.png",
    "brigitte": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/b/be/Brigitte_portrait.png",
    "illari": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/5/50/Illari_portrait.png",
    "juno": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/a/a5/Juno_portrait.png",
    "kiriko": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/4/4f/Kiriko_portrait.png",
    "lifeweaver": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/0/0a/Lifeweaver_portrait.png",
    "lucio": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/6/60/L%C3%BAcio_portrait.png",
    "mercy": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/3/3b/Mercy_portrait.png",
    "moira": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/4/41/Moira_portrait.png",
    "zenyatta": "https://static.wikia.nocookie.net/overwatch_gamepedia/images/7/7c/Zenyatta_portrait.png",
}

HERO_NAMES = {
    "dva": "D.Va",
    "doomfist": "Doomfist",
    "junker_queen": "Junker Queen",
    "mauga": "Mauga",
    "orisa": "Orisa",
    "ramattra": "Ramattra",
    "reinhardt": "Reinhardt",
    "roadhog": "Roadhog",
    "sigma": "Sigma",
    "winston": "Winston",
    "wrecking_ball": "Wrecking Ball",
    "zarya": "Zarya",
    "ashe": "Ashe",
    "bastion": "Bastion",
    "cassidy": "Cassidy",
    "echo": "Echo",
    "genji": "Genji",
    "hanzo": "Hanzo",
    "junkrat": "Junkrat",
    "mei": "Mei",
    "pharah": "Pharah",
    "reaper": "Reaper",
    "sojourn": "Sojourn",
    "soldier_76": "Soldier: 76",
    "sombra": "Sombra",
    "symmetra": "Symmetra",
    "torbjorn": "Torbjörn",
    "tracer": "Tracer",
    "venture": "Venture",
    "widowmaker": "Widowmaker",
    "ana": "Ana",
    "baptiste": "Baptiste",
    "brigitte": "Brigitte",
    "illari": "Illari",
    "juno": "Juno",
    "kiriko": "Kiriko",
    "lifeweaver": "Lifeweaver",
    "lucio": "Lúcio",
    "mercy": "Mercy",
    "moira": "Moira",
    "zenyatta": "Zenyatta",
}

def download_portrait(hero_id, url):
    """Download hero portrait"""
    filepath = os.path.join(ICONS_DIR, f"{hero_id}.png")

    # Skip if already exists
    if os.path.exists(filepath):
        print(f"✓ {HERO_NAMES[hero_id]} already exists")
        return True

    try:
        headers = {'User-Agent': 'Mozilla/5.0'}
        response = requests.get(url, headers=headers, timeout=15)
        response.raise_for_status()

        with open(filepath, 'wb') as f:
            f.write(response.content)

        print(f"✓ Downloaded {HERO_NAMES[hero_id]}")
        return True
    except Exception as e:
        print(f"✗ Failed to download {HERO_NAMES[hero_id]}: {e}")
        return False

def main():
    print("Downloading Overwatch 2 hero portraits...")

    success_count = 0
    hero_data = []

    for hero_id, url in HERO_PORTRAITS.items():
        if download_portrait(hero_id, url):
            success_count += 1
            hero_data.append({
                "id": hero_id,
                "name": HERO_NAMES[hero_id],
                "icon": f"/images/icons/overwatch/{hero_id}.png"
            })

    # Save JSON
    output = {"heroes": hero_data}
    with open(OUTPUT_JSON, 'w') as f:
        json.dump(output, f, indent=2)

    print(f"\n✓ Downloaded {success_count}/{len(HERO_PORTRAITS)} portraits")
    print(f"✓ Saved to {OUTPUT_JSON}")

if __name__ == "__main__":
    main()
