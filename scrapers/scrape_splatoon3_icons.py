#\!/usr/bin/env python3
# AI-GENERATED: This script was generated using Claude AI
# Purpose: Scrape Splatoon 3 weapon icons from Inkipedia

"""
Scrape Splatoon 3 weapon icons from Inkipedia
Downloads badge-style weapon icons and creates a JSON database
"""

import requests
from bs4 import BeautifulSoup
import json
import os
import re
import time
from urllib.parse import urljoin

# Base URL for Inkipedia
BASE_URL = "https://splatoonwiki.org"
WEAPONS_URL = f"{BASE_URL}/wiki/List_of_weapons_in_Splatoon_3"

# Output directory
ICONS_DIR = "../images/icons/splatoon_3"
os.makedirs(ICONS_DIR, exist_ok=True)

def clean_weapon_name(name):
    """Clean and format weapon name for file naming"""
    # Remove any extra whitespace
    name = name.strip()

    # Replace spaces with underscores
    name = name.replace(' ', '_')

    # Remove special characters but keep hyphens and underscores
    name = re.sub(r'[^\w\-]', '', name)

    # Convert to lowercase
    name = name.lower()

    return name

def format_display_name(name):
    """Format weapon name for display"""
    return name.strip()

def download_image(url, filepath):
    """Download an image from URL to filepath"""
    try:
        # Ensure URL is absolute
        if url.startswith('//'):
            url = 'https:' + url
        elif url.startswith('/'):
            url = urljoin(BASE_URL, url)

        response = requests.get(url, timeout=10)
        response.raise_for_status()

        with open(filepath, 'wb') as f:
            f.write(response.content)

        print(f"✓ Downloaded: {os.path.basename(filepath)}")
        return True
    except Exception as e:
        print(f"✗ Failed to download {url}: {e}")
        return False

def scrape_weapons():
    """Scrape weapon data from Inkipedia"""
    print(f"Fetching weapons from {WEAPONS_URL}...")

    try:
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
        response = requests.get(WEAPONS_URL, headers=headers, timeout=15)
        response.raise_for_status()
    except Exception as e:
        print(f"Error fetching page: {e}")
        return []

    soup = BeautifulSoup(response.content, 'html.parser')
    weapons = []

    # Find the main weapons data table
    # Look for tables with sortable class or data-table
    tables = soup.find_all('table', class_='wikitable')

    print(f"Found {len(tables)} tables on the page")

    for table_idx, table in enumerate(tables):
        print(f"\nProcessing table {table_idx + 1}...")
        rows = table.find_all('tr')

        for row in rows:
            cells = row.find_all(['td', 'th'])

            if len(cells) < 2:
                continue

            # First cell should contain weapon image and name
            first_cell = cells[0]

            # Look for images in the first cell
            images = first_cell.find_all('img')

            if not images:
                continue

            # Get the weapon image (usually the larger one or first one)
            weapon_img = None
            for img in images:
                src = img.get('src', '')
                alt = img.get('alt', '')

                # Look for weapon images (usually have "weapon" in alt or src)
                if any(keyword in alt.lower() for keyword in ['weapon', 's3_', 'splatoon_3']):
                    weapon_img = img
                    break
                elif any(keyword in src.lower() for keyword in ['weapon', 's3_']):
                    weapon_img = img
                    break

            # If no specific weapon image found, use the first image
            if not weapon_img and images:
                weapon_img = images[0]

            if not weapon_img:
                continue

            # Get weapon name from link or alt text
            name_link = first_cell.find('a', href=True)
            if name_link:
                weapon_name = name_link.get_text(strip=True)
            else:
                weapon_name = weapon_img.get('alt', '').replace('S3 Weapon Main ', '').replace('weapon icon', '').strip()

            if not weapon_name or len(weapon_name) < 2:
                continue

            # Skip non-weapon entries
            skip_words = ['main', 'sub', 'special', 'weapon', 'id', 'class', 'level', 'price', 'points']
            if weapon_name.lower() in skip_words:
                continue

            # Get icon URL
            icon_url = weapon_img.get('src', '')
            if not icon_url:
                continue

            weapon_id = clean_weapon_name(weapon_name)
            display_name = format_display_name(weapon_name)

            weapons.append({
                'id': weapon_id,
                'name': display_name,
                'icon_url': icon_url,
                'icon_path': f"/images/icons/splatoon_3/{weapon_id}.png"
            })

    # Remove duplicates based on weapon_id
    seen = set()
    unique_weapons = []
    for weapon in weapons:
        if weapon['id'] not in seen:
            seen.add(weapon['id'])
            unique_weapons.append(weapon)

    return unique_weapons

def main():
    print("=" * 60)
    print("Splatoon 3 Weapon Icon Scraper")
    print("=" * 60)
    print()

    # Scrape weapon data
    weapons = scrape_weapons()

    if not weapons:
        print("\n⚠ No weapons found!")
        print("This might be because:")
        print("  - The page structure has changed")
        print("  - Network connectivity issues")
        print("  - The website is blocking automated requests")
        return

    print(f"\nFound {len(weapons)} unique weapons")
    print()

    # Show sample weapons
    print("Sample weapons found:")
    for weapon in weapons[:5]:
        print(f"  - {weapon['name']} ({weapon['id']})")
    print()

    # Download icons
    print("Downloading weapon icons...")
    successful = 0
    failed = 0

    for weapon in weapons:
        filename = f"{weapon['id']}.png"
        filepath = os.path.join(ICONS_DIR, filename)

        # Skip if already downloaded
        if os.path.exists(filepath):
            print(f"⊘ Skipped (already exists): {filename}")
            successful += 1
            continue

        if download_image(weapon['icon_url'], filepath):
            successful += 1
        else:
            failed += 1

        # Be nice to the server
        time.sleep(0.5)

    print()
    print(f"Download complete: {successful} successful, {failed} failed")
    print()

    # Create JSON database
    weapons_data = {
        'weapons': [
            {
                'id': w['id'],
                'name': w['name'],
                'icon': w['icon_path']
            }
            for w in weapons
        ]
    }

    json_path = 'splatoon3_weapons.json'
    with open(json_path, 'w', encoding='utf-8') as f:
        json.dump(weapons_data, f, indent=2, ensure_ascii=False)

    print(f"✓ Created weapon database: {json_path}")
    print(f"✓ Total weapons: {len(weapons_data['weapons'])}")
    print()
    print("Done!")

if __name__ == '__main__':
    main()
