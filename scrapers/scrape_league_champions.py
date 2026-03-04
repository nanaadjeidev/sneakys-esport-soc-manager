#\!/usr/bin/env python3
# AI-GENERATED: This script was generated using Claude AI
# Purpose: Scrape League of Legends champion icons using Riot's Data Dragon API

"""
Scrape League of Legends champion icons using Riot's Data Dragon API
"""

import os
import requests
import json

# Data Dragon API URLs
VERSION_URL = "https://ddragon.leagueoflegends.com/api/versions.json"
CHAMPIONS_URL = "https://ddragon.leagueoflegends.com/cdn/{version}/data/en_US/champion.json"
ICON_URL = "https://ddragon.leagueoflegends.com/cdn/{version}/img/champion/{champion_id}.png"

ICONS_DIR = "../images/icons/league"
OUTPUT_JSON = "../data/league_champions.json"

# Create icons directory if it doesn't exist
os.makedirs(ICONS_DIR, exist_ok=True)

def clean_champion_name(name):
    """Convert champion name to valid ID (lowercase, underscores, no special chars)"""
    name = name.replace(' ', '_')
    name = name.replace("'", '')
    name = name.replace('.', '')
    return name.lower()

def download_champion_icon(champion_id, champion_name, version):
    """Download champion icon"""
    clean_id = clean_champion_name(champion_name)
    filename = f"{clean_id}.png"
    filepath = os.path.join(ICONS_DIR, filename)

    # Skip if already downloaded
    if os.path.exists(filepath):
        print(f"✓ {champion_name} already exists")
        return filepath

    try:
        # Download the icon using the champion's ID from Data Dragon
        icon_url = ICON_URL.format(version=version, champion_id=champion_id)
        response = requests.get(icon_url, timeout=10)
        response.raise_for_status()

        with open(filepath, 'wb') as f:
            f.write(response.content)

        print(f"✓ Downloaded {champion_name}")
        return filepath
    except Exception as e:
        print(f"✗ Failed to download {champion_name}: {e}")
        return None

def scrape_league_champions():
    """Scrape League of Legends champion icons from Data Dragon"""
    print("Scraping League of Legends champions from Data Dragon...")

    try:
        # Get latest version
        print("Fetching latest version...")
        response = requests.get(VERSION_URL, timeout=10)
        response.raise_for_status()
        versions = response.json()
        latest_version = versions[0]
        print(f"Latest version: {latest_version}")

        # Get champion list
        print("Fetching champion list...")
        champions_url = CHAMPIONS_URL.format(version=latest_version)
        response = requests.get(champions_url, timeout=10)
        response.raise_for_status()
        champions_data = response.json()

        champion_list = []

        for champ_id, champ_info in champions_data['data'].items():
            champion_name = champ_info['name']
            filepath = download_champion_icon(champ_id, champion_name, latest_version)

            if filepath:
                clean_id = clean_champion_name(champion_name)
                champion_list.append({
                    "id": clean_id,
                    "name": champion_name,
                    "icon": f"/images/icons/league/{clean_id}.png"
                })

        # Save JSON database
        output = {"champions": champion_list}
        with open(OUTPUT_JSON, 'w') as f:
            json.dump(output, f, indent=2)

        print(f"\n✓ Scraped {len(champion_list)} League champions")
        print(f"✓ Saved to {OUTPUT_JSON}")

        return champion_list

    except Exception as e:
        print(f"✗ Error: {e}")
        return []

if __name__ == "__main__":
    scrape_league_champions()
