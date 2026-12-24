#!/usr/bin/env python3
"""
Download missing 2025 Overwatch heroes
"""

import os
import requests
import json

ICONS_DIR = "../images/icons/overwatch"
OUTPUT_JSON = "../data/overwatch_heroes.json"

# Create icons directory
os.makedirs(ICONS_DIR, exist_ok=True)

# Missing 2025 Heroes with correct URLs
NEW_HEROES = {
    "juno": ("Juno", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/f/fc/Icon-Juno.png"),
    "hazard": ("Hazard", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/5/5c/Icon-Hazard.png"),
    "wuyang": ("Wuyang", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/6/6c/Icon-Wuyang.png"),
    "freja": ("Freja", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/d/d7/Icon-Freja.png"),
    "vendetta": ("Vendetta", "https://static.wikia.nocookie.net/overwatch_gamepedia/images/b/ba/Icon-Vendetta.png"),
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
    print("Downloading missing 2025 Overwatch heroes...")

    success_count = 0
    new_heroes_data = []

    for hero_id, (name, url) in NEW_HEROES.items():
        if download_icon(hero_id, name, url):
            success_count += 1
            new_heroes_data.append({
                "id": hero_id,
                "name": name,
                "icon": f"/images/icons/overwatch/{hero_id}.png"
            })

    # Load existing heroes
    try:
        with open(OUTPUT_JSON, 'r') as f:
            data = json.load(f)
            existing_heroes = data.get('heroes', [])
    except:
        existing_heroes = []

    # Merge with existing heroes (avoid duplicates)
    existing_ids = {h['id'] for h in existing_heroes}
    for hero in new_heroes_data:
        if hero['id'] not in existing_ids:
            existing_heroes.append(hero)

    # Sort by name
    existing_heroes.sort(key=lambda x: x['name'])

    # Save updated JSON
    output = {"heroes": existing_heroes}
    with open(OUTPUT_JSON, 'w') as f:
        json.dump(output, f, indent=2)

    print(f"\n✓ Downloaded {success_count}/{len(NEW_HEROES)} new heroes")
    print(f"✓ Total heroes: {len(existing_heroes)}")
    print(f"✓ Saved to {OUTPUT_JSON}")

if __name__ == "__main__":
    main()
