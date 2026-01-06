#\!/usr/bin/env python3
# AI-GENERATED: This script was generated using Claude AI
# Purpose: Scrape Rainbow Six Siege operator icons from Liquipedia

"""
Scrape Rainbow Six Siege operator icons from Liquipedia
"""

import os
import requests
from bs4 import BeautifulSoup
import json

BASE_URL = "https://liquipedia.net"
OPERATORS_URL = f"{BASE_URL}/rainbowsix/Portal:Operators"
ICONS_DIR = "../images/icons/siege"
OUTPUT_JSON = "../data/siege_operators.json"

# Create icons directory if it doesn't exist
os.makedirs(ICONS_DIR, exist_ok=True)

def clean_operator_name(name):
    """Convert operator name to valid ID (lowercase, underscores, no special chars)"""
    name = name.replace(' ', '_')
    name = name.replace('.', '')
    return name.lower()

def download_operator_icon(operator_name, icon_url):
    """Download operator icon"""
    operator_id = clean_operator_name(operator_name)
    filename = f"{operator_id}.png"
    filepath = os.path.join(ICONS_DIR, filename)

    # Skip if already downloaded
    if os.path.exists(filepath):
        print(f"✓ {operator_name} already exists")
        return filepath

    try:
        # Download the icon
        response = requests.get(icon_url, timeout=10)
        response.raise_for_status()

        with open(filepath, 'wb') as f:
            f.write(response.content)

        print(f"✓ Downloaded {operator_name}")
        return filepath
    except Exception as e:
        print(f"✗ Failed to download {operator_name}: {e}")
        return None

def scrape_siege_operators():
    """Scrape Rainbow Six Siege operator icons from Liquipedia"""
    print("Scraping Rainbow Six Siege operators from Liquipedia...")

    # Manually defined operator list
    operators = [
        # Attackers
        "Sledge", "Thatcher", "Ash", "Thermite", "Twitch", "Montagne",
        "Glaz", "Fuze", "Blitz", "IQ", "Buck", "Blackbeard", "Capitao",
        "Hibana", "Jackal", "Ying", "Zofia", "Dokkaebi", "Lion", "Finka",
        "Maverick", "Nomad", "Gridlock", "Nokk", "Amaru", "Kali", "Iana",
        "Ace", "Zero", "Flores", "Osa", "Sens", "Grim", "Brava", "Ram",
        "Deimos", "Striker",
        # Defenders
        "Smoke", "Mute", "Castle", "Pulse", "Doc", "Rook", "Jager",
        "Bandit", "Frost", "Valkyrie", "Caveira", "Echo", "Mira", "Lesion",
        "Ela", "Vigil", "Maestro", "Alibi", "Clash", "Kaid", "Mozzie",
        "Warden", "Goyo", "Wamai", "Oryx", "Melusi", "Aruni", "Thunderbird",
        "Thorn", "Azami", "Solis", "Fenrir", "Tubarao", "Skopos"
    ]

    operator_data = []

    for operator_name in operators:
        # Construct Liquipedia operator page URL
        operator_url = f"{BASE_URL}/rainbowsix/{operator_name}"

        try:
            response = requests.get(operator_url, timeout=10)
            response.raise_for_status()
            soup = BeautifulSoup(response.content, 'html.parser')

            # Find operator icon - typically in infobox
            infobox = soup.find('div', class_='infobox-image')
            icon_elem = None

            if infobox:
                icon_elem = infobox.find('img')

            if not icon_elem:
                # Try alternative search
                icon_elem = soup.find('img', {'alt': operator_name})

            if icon_elem and 'src' in icon_elem.attrs:
                icon_url = icon_elem['src']
                if not icon_url.startswith('http'):
                    icon_url = BASE_URL + icon_url

                filepath = download_operator_icon(operator_name, icon_url)
                if filepath:
                    operator_id = clean_operator_name(operator_name)
                    operator_data.append({
                        "id": operator_id,
                        "name": operator_name,
                        "icon": f"/images/icons/siege/{operator_id}.png"
                    })
            else:
                print(f"✗ Could not find icon for {operator_name}")

        except Exception as e:
            print(f"✗ Error processing {operator_name}: {e}")

    # Save JSON database
    output = {"operators": operator_data}
    with open(OUTPUT_JSON, 'w') as f:
        json.dump(output, f, indent=2)

    print(f"\n✓ Scraped {len(operator_data)} Siege operators")
    print(f"✓ Saved to {OUTPUT_JSON}")

    return operator_data

if __name__ == "__main__":
    scrape_siege_operators()
