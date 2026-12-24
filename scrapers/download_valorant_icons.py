#!/usr/bin/env python3
"""
Download Valorant agent icons from Valorant Fandom Wiki
These are the circular portrait icons used in agent select
"""

import os
import requests
import json

ICONS_DIR = "../images/icons/valorant"
OUTPUT_JSON = "../data/valorant_agents.json"

# Create icons directory
os.makedirs(ICONS_DIR, exist_ok=True)

# Valorant agents - trying pattern: https://static.wikia.nocookie.net/valorant/images/[hash]/[Agent]_icon.png
# Format: agent_id: (display_name, wiki_filename)
AGENT_DATA = {
    # Controllers
    "astra": ("Astra", "Astra"),
    "brimstone": ("Brimstone", "Brimstone"),
    "harbor": ("Harbor", "Harbor"),
    "omen": ("Omen", "Omen"),
    "viper": ("Viper", "Viper"),
    "clove": ("Clove", "Clove"),

    # Duelists
    "iso": ("Iso", "Iso"),
    "jett": ("Jett", "Jett"),
    "neon": ("Neon", "Neon"),
    "phoenix": ("Phoenix", "Phoenix"),
    "raze": ("Raze", "Raze"),
    "reyna": ("Reyna", "Reyna"),
    "yoru": ("Yoru", "Yoru"),

    # Initiators
    "breach": ("Breach", "Breach"),
    "fade": ("Fade", "Fade"),
    "gekko": ("Gekko", "Gekko"),
    "kay_o": ("KAY/O", "KAYO"),
    "skye": ("Skye", "Skye"),
    "sova": ("Sova", "Sova"),

    # Sentinels
    "chamber": ("Chamber", "Chamber"),
    "cypher": ("Cypher", "Cypher"),
    "deadlock": ("Deadlock", "Deadlock"),
    "killjoy": ("Killjoy", "Killjoy"),
    "sage": ("Sage", "Sage"),
    "vyse": ("Vyse", "Vyse"),
}

def download_icon(agent_id, name, wiki_name):
    """Download agent icon - try multiple URL patterns"""
    filepath = os.path.join(ICONS_DIR, f"{agent_id}.png")

    # Skip if exists
    if os.path.exists(filepath):
        print(f"✓ {name} already exists")
        return True

    # Try different URL patterns
    url_patterns = [
        f"https://static.wikia.nocookie.net/valorant/images/{wiki_name}_icon.png",
        f"https://static.wikia.nocookie.net/valorant/images/{wiki_name}_VALORANT_Portrait.png",
    ]

    headers = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }

    for url_pattern in url_patterns:
        try:
            # Try to find the actual URL by visiting the agent page
            agent_page_url = f"https://valorant.fandom.com/wiki/File:{wiki_name}_icon.png"
            response = requests.get(agent_page_url, headers=headers, timeout=15)

            if response.status_code == 200:
                # Try to extract image URL from page
                from bs4 import BeautifulSoup
                soup = BeautifulSoup(response.content, 'html.parser')
                img_tag = soup.find('img', {'class': 'thumbimage'})

                if img_tag and 'src' in img_tag.attrs:
                    img_url = img_tag['src']
                    if not img_url.startswith('http'):
                        img_url = 'https:' + img_url

                    # Download the actual image
                    img_response = requests.get(img_url, headers=headers, timeout=15)
                    img_response.raise_for_status()

                    with open(filepath, 'wb') as f:
                        f.write(img_response.content)

                    print(f"✓ Downloaded {name}")
                    return True
        except Exception as e:
            continue

    print(f"✗ Failed to download {name}")
    return False

def main():
    print("Downloading Valorant agent icons...")

    success_count = 0
    agent_data = []

    for agent_id, (name, wiki_name) in AGENT_DATA.items():
        if download_icon(agent_id, name, wiki_name):
            success_count += 1
            agent_data.append({
                "id": agent_id,
                "name": name,
                "icon": f"/images/icons/valorant/{agent_id}.png"
            })

    # Save JSON
    output = {"agents": agent_data}
    with open(OUTPUT_JSON, 'w') as f:
        json.dump(output, f, indent=2)

    print(f"\n✓ Downloaded {success_count}/{len(AGENT_DATA)} icons")
    print(f"✓ Saved to {OUTPUT_JSON}")

if __name__ == "__main__":
    main()
