#\!/usr/bin/env python3
# AI-GENERATED: This script was generated using Claude AI
# Purpose: Scrape Overwatch 2 hero icons from Liquipedia

"""
Scrape Overwatch 2 hero icons from Liquipedia
"""

import os
import requests
from bs4 import BeautifulSoup
import json
import re

BASE_URL = "https://liquipedia.net"
HEROES_URL = f"{BASE_URL}/overwatch/Portal:Heroes"
ICONS_DIR = "../images/icons/overwatch"
OUTPUT_JSON = "../data/overwatch_heroes.json"

# Create icons directory if it doesn't exist
os.makedirs(ICONS_DIR, exist_ok=True)

def clean_hero_name(name):
    """Convert hero name to valid ID (lowercase, underscores, no special chars)"""
    # Handle special cases
    name = name.replace(':', '')
    name = name.replace('.', '')
    name = name.replace(' ', '_')
    return name.lower()

def download_hero_icon(hero_name, icon_url):
    """Download hero icon"""
    hero_id = clean_hero_name(hero_name)
    filename = f"{hero_id}.png"
    filepath = os.path.join(ICONS_DIR, filename)

    # Skip if already downloaded
    if os.path.exists(filepath):
        print(f"✓ {hero_name} already exists")
        return filepath

    try:
        # Download the icon
        response = requests.get(icon_url, timeout=10)
        response.raise_for_status()

        with open(filepath, 'wb') as f:
            f.write(response.content)

        print(f"✓ Downloaded {hero_name}")
        return filepath
    except Exception as e:
        print(f"✗ Failed to download {hero_name}: {e}")
        return None

def scrape_overwatch_heroes():
    """Scrape Overwatch hero icons from Liquipedia"""
    print("Scraping Overwatch heroes from Liquipedia...")

    # Manually defined hero list for Overwatch 2 (more reliable than scraping)
    heroes = [
        # Tank
        "D.Va", "Doomfist", "Junker Queen", "Mauga", "Orisa", "Ramattra",
        "Reinhardt", "Roadhog", "Sigma", "Winston", "Wrecking Ball", "Zarya",
        # Damage
        "Ashe", "Bastion", "Cassidy", "Echo", "Genji", "Hanzo", "Junkrat",
        "Mei", "Pharah", "Reaper", "Sojourn", "Soldier: 76", "Sombra",
        "Symmetra", "Torbjorn", "Tracer", "Venture", "Widowmaker",
        # Support
        "Ana", "Baptiste", "Brigitte", "Illari", "Juno", "Kiriko",
        "Lifeweaver", "Lucio", "Mercy", "Moira", "Zenyatta"
    ]

    hero_data = []

    for hero_name in heroes:
        # Construct Liquipedia hero page URL
        hero_page_name = hero_name.replace(' ', '_').replace(':', '')
        hero_url = f"{BASE_URL}/overwatch/{hero_page_name}"

        try:
            response = requests.get(hero_url, timeout=10)
            response.raise_for_status()
            soup = BeautifulSoup(response.content, 'html.parser')

            # Find hero icon - typically in infobox
            icon_elem = soup.find('img', {'alt': re.compile(hero_name, re.IGNORECASE)})
            if not icon_elem:
                # Try finding in infobox-image
                infobox = soup.find('div', class_='infobox-image')
                if infobox:
                    icon_elem = infobox.find('img')

            if icon_elem and 'src' in icon_elem.attrs:
                icon_url = icon_elem['src']
                if not icon_url.startswith('http'):
                    icon_url = BASE_URL + icon_url

                filepath = download_hero_icon(hero_name, icon_url)
                if filepath:
                    hero_id = clean_hero_name(hero_name)
                    hero_data.append({
                        "id": hero_id,
                        "name": hero_name,
                        "icon": f"/images/icons/overwatch/{hero_id}.png"
                    })
            else:
                print(f"✗ Could not find icon for {hero_name}")

        except Exception as e:
            print(f"✗ Error processing {hero_name}: {e}")

    # Save JSON database
    output = {"heroes": hero_data}
    with open(OUTPUT_JSON, 'w') as f:
        json.dump(output, f, indent=2)

    print(f"\n✓ Scraped {len(hero_data)} Overwatch heroes")
    print(f"✓ Saved to {OUTPUT_JSON}")

    return hero_data

if __name__ == "__main__":
    scrape_overwatch_heroes()
