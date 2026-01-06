#!/usr/bin/env python3
"""
Download Valorant agent headshot icons from Valorant Fandom Wiki
These are the square headshot portraits used in agent select
"""

import os
import requests
import json

ICONS_DIR = "../images/icons/valorant"
OUTPUT_JSON = "../data/valorant_agents.json"

# Create icons directory
os.makedirs(ICONS_DIR, exist_ok=True)

# Valorant agents with headshot icon URLs
AGENT_DATA = {
    # Controllers
    "astra": ("Astra", "https://static.wikia.nocookie.net/valorant/images/0/08/Astra_icon.png"),
    "brimstone": ("Brimstone", "https://static.wikia.nocookie.net/valorant/images/4/4d/Brimstone_icon.png"),
    "clove": ("Clove", "https://static.wikia.nocookie.net/valorant/images/a/a8/Clove_icon.png"),
    "harbor": ("Harbor", "https://static.wikia.nocookie.net/valorant/images/f/f3/Harbor_icon.png"),
    "omen": ("Omen", "https://static.wikia.nocookie.net/valorant/images/b/b0/Omen_icon.png"),
    "viper": ("Viper", "https://static.wikia.nocookie.net/valorant/images/5/5f/Viper_icon.png"),

    # Duelists
    "iso": ("Iso", "https://static.wikia.nocookie.net/valorant/images/2/2c/Iso_icon.png"),
    "jett": ("Jett", "https://static.wikia.nocookie.net/valorant/images/3/35/Jett_icon.png"),
    "neon": ("Neon", "https://static.wikia.nocookie.net/valorant/images/d/d0/Neon_icon.png"),
    "phoenix": ("Phoenix", "https://static.wikia.nocookie.net/valorant/images/1/14/Phoenix_icon.png"),
    "raze": ("Raze", "https://static.wikia.nocookie.net/valorant/images/9/9c/Raze_icon.png"),
    "reyna": ("Reyna", "https://static.wikia.nocookie.net/valorant/images/b/b0/Reyna_icon.png"),
    "yoru": ("Yoru", "https://static.wikia.nocookie.net/valorant/images/d/d4/Yoru_icon.png"),

    # Initiators
    "breach": ("Breach", "https://static.wikia.nocookie.net/valorant/images/5/53/Breach_icon.png"),
    "fade": ("Fade", "https://static.wikia.nocookie.net/valorant/images/a/a6/Fade_icon.png"),
    "gekko": ("Gekko", "https://static.wikia.nocookie.net/valorant/images/6/66/Gekko_icon.png"),
    "kay_o": ("KAY/O", "https://static.wikia.nocookie.net/valorant/images/f/f0/KAYO_icon.png"),
    "skye": ("Skye", "https://static.wikia.nocookie.net/valorant/images/3/33/Skye_icon.png"),
    "sova": ("Sova", "https://static.wikia.nocookie.net/valorant/images/4/49/Sova_icon.png"),
    "tejo": ("Tejo", "https://static.wikia.nocookie.net/valorant/images/9/90/Tejo_icon.png"),

    # Sentinels
    "chamber": ("Chamber", "https://static.wikia.nocookie.net/valorant/images/0/09/Chamber_icon.png"),
    "cypher": ("Cypher", "https://static.wikia.nocookie.net/valorant/images/8/88/Cypher_icon.png"),
    "deadlock": ("Deadlock", "https://static.wikia.nocookie.net/valorant/images/e/eb/Deadlock_icon.png"),
    "killjoy": ("Killjoy", "https://static.wikia.nocookie.net/valorant/images/1/15/Killjoy_icon.png"),
    "sage": ("Sage", "https://static.wikia.nocookie.net/valorant/images/7/74/Sage_icon.png"),
    "vyse": ("Vyse", "https://static.wikia.nocookie.net/valorant/images/2/21/Vyse_icon.png"),
}

def download_icon(agent_id, name, url):
    """Download agent headshot icon"""
    filepath = os.path.join(ICONS_DIR, f"{agent_id}.png")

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
    print("Downloading Valorant agent headshot icons...")
    print("Replacing full-body icons with headshot portraits...\n")

    success_count = 0
    agent_data = []

    for agent_id, (name, url) in AGENT_DATA.items():
        if download_icon(agent_id, name, url):
            success_count += 1
            agent_data.append({
                "id": agent_id,
                "name": name,
                "icon": f"/images/icons/valorant/{agent_id}.png"
            })

    # Sort by name
    agent_data.sort(key=lambda x: x['name'])

    # Save JSON
    output = {"agents": agent_data}
    with open(OUTPUT_JSON, 'w') as f:
        json.dump(output, f, indent=2)

    print(f"\n✓ Downloaded {success_count}/{len(AGENT_DATA)} headshot icons")
    print(f"✓ Total agents: {len(agent_data)}")
    print(f"✓ Saved to {OUTPUT_JSON}")

if __name__ == "__main__":
    main()
