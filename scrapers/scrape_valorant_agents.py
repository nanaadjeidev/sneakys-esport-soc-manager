#\!/usr/bin/env python3
# AI-GENERATED: This script was generated using Claude AI
# Purpose: Scrape Valorant agent icons from Liquipedia

"""
Scrape Valorant agent icons from Liquipedia
"""

import os
import requests
from bs4 import BeautifulSoup
import json

BASE_URL = "https://liquipedia.net"
AGENTS_URL = f"{BASE_URL}/valorant/Portal:Agents"
ICONS_DIR = "../images/icons/valorant"
OUTPUT_JSON = "../data/valorant_agents.json"

# Create icons directory if it doesn't exist
os.makedirs(ICONS_DIR, exist_ok=True)

def clean_agent_name(name):
    """Convert agent name to valid ID (lowercase, underscores, no special chars)"""
    name = name.replace(' ', '_')
    name = name.replace('/', '_')
    return name.lower()

def download_agent_icon(agent_name, icon_url):
    """Download agent icon"""
    agent_id = clean_agent_name(agent_name)
    filename = f"{agent_id}.png"
    filepath = os.path.join(ICONS_DIR, filename)

    # Skip if already downloaded
    if os.path.exists(filepath):
        print(f"✓ {agent_name} already exists")
        return filepath

    try:
        # Download the icon
        response = requests.get(icon_url, timeout=10)
        response.raise_for_status()

        with open(filepath, 'wb') as f:
            f.write(response.content)

        print(f"✓ Downloaded {agent_name}")
        return filepath
    except Exception as e:
        print(f"✗ Failed to download {agent_name}: {e}")
        return None

def scrape_valorant_agents():
    """Scrape Valorant agent icons from Liquipedia"""
    print("Scraping Valorant agents from Liquipedia...")

    # Manually defined agent list (more reliable)
    agents = [
        # Controllers
        "Astra", "Brimstone", "Harbor", "Omen", "Viper", "Clove",
        # Duelists
        "Iso", "Jett", "Neon", "Phoenix", "Raze", "Reyna", "Yoru",
        # Initiators
        "Breach", "Fade", "Gekko", "KAY/O", "Skye", "Sova",
        # Sentinels
        "Chamber", "Cypher", "Deadlock", "Killjoy", "Sage", "Vyse"
    ]

    agent_data = []

    for agent_name in agents:
        # Construct Liquipedia agent page URL
        agent_page_name = agent_name.replace('/', '%2F')
        agent_url = f"{BASE_URL}/valorant/{agent_page_name}"

        try:
            response = requests.get(agent_url, timeout=10)
            response.raise_for_status()
            soup = BeautifulSoup(response.content, 'html.parser')

            # Find agent icon - typically in infobox
            infobox = soup.find('div', class_='infobox-image')
            icon_elem = None

            if infobox:
                icon_elem = infobox.find('img')

            if not icon_elem:
                # Try alternative search
                icon_elem = soup.find('img', {'alt': agent_name})

            if icon_elem and 'src' in icon_elem.attrs:
                icon_url = icon_elem['src']
                if not icon_url.startswith('http'):
                    icon_url = BASE_URL + icon_url

                filepath = download_agent_icon(agent_name, icon_url)
                if filepath:
                    agent_id = clean_agent_name(agent_name)
                    agent_data.append({
                        "id": agent_id,
                        "name": agent_name,
                        "icon": f"/images/icons/valorant/{agent_id}.png"
                    })
            else:
                print(f"✗ Could not find icon for {agent_name}")

        except Exception as e:
            print(f"✗ Error processing {agent_name}: {e}")

    # Save JSON database
    output = {"agents": agent_data}
    with open(OUTPUT_JSON, 'w') as f:
        json.dump(output, f, indent=2)

    print(f"\n✓ Scraped {len(agent_data)} Valorant agents")
    print(f"✓ Saved to {OUTPUT_JSON}")

    return agent_data

if __name__ == "__main__":
    scrape_valorant_agents()
