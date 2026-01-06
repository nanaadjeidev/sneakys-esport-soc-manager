#!/usr/bin/env python3
"""
Download Overwatch 2 hero icons from Overwatch Fandom Wiki
These are the 256x256 circular portrait icons used in the game
"""

import os
import requests
import json

ICONS_DIR = "../images/icons/overwatch"
OUTPUT_JSON = "../data/overwatch_heroes.json"

# Create icons directory
os.makedirs(ICONS_DIR, exist_ok=True)

# Hero icons from Overwatch Fandom Wiki
# Format: hero_id: (display_name, icon_url)
HERO_DATA = {
    # Tank
    "dva": ("D.Va", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/1/19/Icon-D.Va.png"),
    "doomfist": ("Doomfist", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/a/a1/Icon-Doomfist.png"),
    "junker_queen": ("Junker Queen", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/2/2b/Icon-Junker_Queen.png"),
    "mauga": ("Mauga", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/3/39/Icon-Mauga.png"),
    "orisa": ("Orisa", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/1/11/Icon-Orisa.png"),
    "ramattra": ("Ramattra", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/6/6f/Icon-Ramattra.png"),
    "reinhardt": ("Reinhardt", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/8/83/Icon-Reinhardt.png"),
    "roadhog": ("Roadhog", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/1/16/Icon-Roadhog.png"),
    "sigma": ("Sigma", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/e/e0/Icon-Sigma.png"),
    "winston": ("Winston", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/f/f8/Icon-Winston.png"),
    "wrecking_ball": ("Wrecking Ball", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/c/ca/Icon-Wrecking_Ball.png"),
    "zarya": ("Zarya", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/7/75/Icon-Zarya.png"),

    # Damage
    "ashe": ("Ashe", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/b/be/Icon-Ashe.png"),
    "bastion": ("Bastion", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/5/51/Icon-Bastion.png"),
    "cassidy": ("Cassidy", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/5/5b/Icon-cassidy.png"),
    "echo": ("Echo", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/d/d6/Icon-Echo.png"),
    "genji": ("Genji", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/1/1c/Icon-Genji.png"),
    "hanzo": ("Hanzo", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/7/71/Icon-Hanzo.png"),
    "junkrat": ("Junkrat", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/9/99/Icon-Junkrat.png"),
    "mei": ("Mei", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/9/99/Icon-Mei.png"),
    "pharah": ("Pharah", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/2/29/Icon-Pharah.png"),
    "reaper": ("Reaper", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/a/a9/Icon-Reaper.png"),
    "sojourn": ("Sojourn", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/e/e0/Icon-Sojourn.png"),
    "soldier_76": ("Soldier: 76", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/2/2b/Icon-Soldier_76.png"),
    "sombra": ("Sombra", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/7/70/Icon-Sombra.png"),
    "symmetra": ("Symmetra", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/0/06/Icon-Symmetra.png"),
    "torbjorn": ("Torbjörn", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/c/ca/Icon-Torbj%C3%B6rn.png"),
    "tracer": ("Tracer", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/2/29/Icon-Tracer.png"),
    "venture": ("Venture", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/a/a0/Icon-Venture.png"),
    "widowmaker": ("Widowmaker", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/5/54/Icon-Widowmaker.png"),

    # Support
    "ana": ("Ana", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/3/3d/Icon-Ana.png"),
    "baptiste": ("Baptiste", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/f/f1/Icon-Baptiste.png"),
    "brigitte": ("Brigitte", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/a/a6/Icon-Brigitte.png"),
    "illari": ("Illari", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/8/86/Icon-Illari.png"),
    "juno": ("Juno", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/f/fc/Icon-Juno.png"),
    "kiriko": ("Kiriko", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/c/ca/Icon-kiriko.png"),
    "lifeweaver": ("Lifeweaver", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/8/86/Icon-Lifeweaver.png"),
    "lucio": ("Lúcio", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/5/51/Icon-L%C3%BAcio.png"),
    "mercy": ("Mercy", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/0/03/Icon-Mercy.png"),
    "moira": ("Moira", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/5/55/Icon-Moira.png"),
    "zenyatta": ("Zenyatta", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/f/f7/Icon-Zenyatta.png"),

    # New 2025 Heroes (may not have icons yet)
    "juno": ("Juno", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/a/a5/Icon-Juno.png"),
    "hazard": ("Hazard", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/h/h0/Icon-Hazard.png"),
    "freja": ("Freja", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/f/f0/Icon-Freja.png"),
    "wuyang": ("Wuyang", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/w/w0/Icon-Wuyang.png"),
    "vendetta": ("Vendetta", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/v/v0/Icon-Vendetta.png"),
}

def download_icon(hero_id, name, url):
    """Download hero icon"""
    filepath = os.path.join(ICONS_DIR, f"{hero_id}.png")

    # Skip if exists
    if os.path.exists(filepath):
        print(f"✓ {name} already exists")
        return True

    try:
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
        response = requests.get(url, headers=headers, timeout=15)
        response.raise_for_status()

        with open(filepath, 'wb') as f:
            f.write(response.content)

        print(f"✓ Downloaded {name}")
        return True
    except Exception as e:
        print(f"✗ Failed to download {name}: {e}")
        return False

def main():
    print("Downloading Overwatch 2 hero icons...")

    success_count = 0
    hero_data = []

    for hero_id, (name, url) in HERO_DATA.items():
        if download_icon(hero_id, name, url):
            success_count += 1
            hero_data.append({
                "id": hero_id,
                "name": name,
                "icon": f"/images/icons/overwatch/{hero_id}.png"
            })

    # Save JSON
    output = {"heroes": hero_data}
    with open(OUTPUT_JSON, 'w') as f:
        json.dump(output, f, indent=2)

    print(f"\n✓ Downloaded {success_count}/{len(HERO_DATA)} icons")
    print(f"✓ Saved to {OUTPUT_JSON}")

if __name__ == "__main__":
    main()
