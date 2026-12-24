#\!/usr/bin/env python3
# AI-GENERATED: This script was generated using Claude AI
# Purpose: Scrape Splatoon 3 weapon badge icons from Inkipedia

"""
Scrape Splatoon 3 weapon badge icons from Inkipedia
Downloads S3 Badge weapon icons (variant 4) and creates a JSON database
"""

import requests
from bs4 import BeautifulSoup
import json
import os
import re
import time
from urllib.parse import urljoin, quote

# Base URL for Inkipedia
BASE_URL = "https://splatoonwiki.org"
BADGE_URL_TEMPLATE = f"{BASE_URL}/wiki/File:S3_Badge_{{weapon}}_4.png"

# Output directory
ICONS_DIR = "../images/icons/splatoon_3"
os.makedirs(ICONS_DIR, exist_ok=True)

# List of all Splatoon 3 weapons (main weapons)
# This list is based on Splatoon 3 as of version 10.0.0
SPLATOON_3_WEAPONS = [
    # Shooters
    ".52 Gal",
    ".52 Gal Deco",
    ".96 Gal",
    ".96 Gal Deco",
    "Aerospray MG",
    "Aerospray PG",
    "Aerospray RG",
    "Splash-o-matic",
    "Neo Splash-o-matic",
    "Splattershot Jr.",
    "Custom Splattershot Jr.",
    "Splattershot",
    "Tentatek Splattershot",
    "Hero Shot Replica",
    "Octo Shot Replica",
    "Order Shot Replica",
    "Splattershot Pro",
    "Forge Splattershot Pro",
    "Sploosh-o-matic",
    "Neo Sploosh-o-matic",
    "N-ZAP '85",
    "N-ZAP '89",
    "Jet Squelcher",
    "Custom Jet Squelcher",
    "H-3 Nozzlenose",
    "H-3 Nozzlenose D",
    "L-3 Nozzlenose",
    "L-3 Nozzlenose D",
    "Squeezer",
    "Foil Squeezer",

    # Blasters
    "Blaster",
    "Custom Blaster",
    "Clash Blaster",
    "Clash Blaster Neo",
    "Luna Blaster",
    "Luna Blaster Neo",
    "Order Blaster Replica",
    "Range Blaster",
    "Custom Range Blaster",
    "Rapid Blaster",
    "Rapid Blaster Deco",
    "Rapid Blaster Pro",
    "Rapid Blaster Pro Deco",
    "S-BLAST '92",
    "S-BLAST '91",

    # Rollers
    "Carbon Roller",
    "Carbon Roller Deco",
    "Splat Roller",
    "Krak-On Splat Roller",
    "Order Roller Replica",
    "Dynamo Roller",
    "Gold Dynamo Roller",
    "Flingza Roller",
    "Foil Flingza Roller",
    "Big Swig Roller",
    "Big Swig Roller Express",

    # Brushes
    "Inkbrush",
    "Inkbrush Nouveau",
    "Octobrush",
    "Octobrush Nouveau",
    "Orderbrush Replica",
    "Painbrush",
    "Painbrush Nouveau",

    # Chargers
    "Classic Squiffer",
    "New Squiffer",
    "Splat Charger",
    "Z+F Splat Charger",
    "Order Charger Replica",
    "Splatterscope",
    "Z+F Splatterscope",
    "E-liter 4K",
    "Custom E-liter 4K",
    "E-liter 4K Scope",
    "Custom E-liter 4K Scope",
    "Bamboozler 14 Mk I",
    "Bamboozler 14 Mk II",
    "Goo Tuber",
    "Custom Goo Tuber",
    "Snipewriter 5H",
    "Snipewriter 5B",

    # Sloshers
    "Slosher",
    "Slosher Deco",
    "Tri-Slosher",
    "Tri-Slosher Nouveau",
    "Order Slosher Replica",
    "Sloshing Machine",
    "Sloshing Machine Neo",
    "Bloblobber",
    "Bloblobber Deco",
    "Explosher",
    "Custom Explosher",
    "Dread Wringer",
    "Dread Wringer D",

    # Splatlings
    "Mini Splatling",
    "Zink Mini Splatling",
    "Heavy Splatling",
    "Heavy Splatling Deco",
    "Order Splatling Replica",
    "Hydra Splatling",
    "Custom Hydra Splatling",
    "Ballpoint Splatling",
    "Ballpoint Splatling Nouveau",
    "Nautilus 47",
    "Nautilus 79",
    "Heavy Edit Splatling",
    "Heavy Edit Splatling Nouveau",

    # Dualies
    "Splat Dualies",
    "Enperry Splat Dualies",
    "Order Dualie Replicas",
    "Dapple Dualies",
    "Dapple Dualies Nouveau",
    "Glooga Dualies",
    "Glooga Dualies Deco",
    "Dualie Squelchers",
    "Custom Dualie Squelchers",
    "Dark Tetra Dualies",
    "Light Tetra Dualies",
    "Douser Dualies FF",
    "Custom Douser Dualies FF",

    # Brellas
    "Splat Brella",
    "Sorella Brella",
    "Order Brella Replica",
    "Tenta Brella",
    "Tenta Sorella Brella",
    "Undercover Brella",
    "Undercover Sorella Brella",
    "Recycled Brella 24 Mk I",
    "Recycled Brella 24 Mk II",

    # Stringers
    "Tri-Stringer",
    "Inkline Tri-Stringer",
    "Order Stringer Replica",
    "REEF-LUX 450",
    "REEF-LUX 450 Deco",
    "Wellstring V",
    "Custom Wellstring V",

    # Splatanas
    "Splatana Stamper",
    "Splatana Stamper Nouveau",
    "Order Splatana Replica",
    "Splatana Wiper",
    "Splatana Wiper Deco",
    "Mint Decavitator",
    "Charcoal Decavitator",
]

def clean_weapon_name(name):
    """Clean and format weapon name for file naming"""
    name = name.strip()
    name = name.replace(' ', '_')
    name = re.sub(r'[^\w\-]', '', name)
    name = name.lower()
    return name

def weapon_name_to_badge_name(weapon_name):
    """Convert weapon display name to badge file name format"""
    # The badge names use spaces and proper capitalization
    # Replace special apostrophes with regular ones
    badge_name = weapon_name.replace("'", "'")
    return badge_name

def download_badge_image(weapon_name, variant=4, suffix=""):
    """Download badge image for a weapon"""
    badge_name = weapon_name_to_badge_name(weapon_name)
    badge_name_encoded = badge_name.replace(' ', '_')

    # Construct the file page URL
    file_page_url = f"{BASE_URL}/wiki/File:S3_Badge_{badge_name_encoded}_{variant}.png"

    weapon_id = clean_weapon_name(weapon_name)
    filename = f"{weapon_id}{suffix}.png"
    filepath = os.path.join(ICONS_DIR, filename)

    # Skip if already downloaded
    if os.path.exists(filepath):
        print(f"⊘ Skipped (exists): {weapon_name} ({variant}★{suffix})")
        return True

    try:
        # Fetch the file page
        response = requests.get(file_page_url, timeout=10)

        if response.status_code == 404:
            print(f"✗ Not found: {weapon_name} ({variant}★{suffix}) - {file_page_url}")
            return False

        response.raise_for_status()

        # Parse the page to find the actual image URL
        soup = BeautifulSoup(response.content, 'html.parser')

        # Find the full resolution image link
        img_link = soup.find('a', class_='internal')
        if not img_link:
            # Try alternative method - find img with the badge name
            img = soup.find('img', alt=lambda x: x and 'S3 Badge' in x)
            if img:
                img_url = img.get('src')
            else:
                print(f"✗ Image not found on page: {weapon_name} ({variant}★{suffix})")
                return False
        else:
            img_url = img_link.get('href')

        # Make URL absolute
        if img_url.startswith('//'):
            img_url = 'https:' + img_url
        elif img_url.startswith('/'):
            img_url = urljoin(BASE_URL, img_url)

        # Download the image
        img_response = requests.get(img_url, timeout=10)
        img_response.raise_for_status()

        with open(filepath, 'wb') as f:
            f.write(img_response.content)

        print(f"✓ Downloaded: {weapon_name} ({variant}★{suffix})")
        return True

    except Exception as e:
        print(f"✗ Error downloading {weapon_name} ({variant}★{suffix}): {e}")
        return False

def main():
    print("=" * 60)
    print("Splatoon 3 Badge Icon Scraper")
    print("=" * 60)
    print(f"\nTotal weapons to download: {len(SPLATOON_3_WEAPONS)}")
    print("Downloading 2 variants per weapon (4★ and 10★)")
    print()

    successful = 0
    failed = 0
    failed_weapons = []

    for idx, weapon in enumerate(SPLATOON_3_WEAPONS, 1):
        print(f"[{idx}/{len(SPLATOON_3_WEAPONS)}] {weapon}")

        # Download 4-star badge (regular)
        if download_badge_image(weapon, variant=4, suffix=""):
            successful += 1
        else:
            failed += 1
            failed_weapons.append(f"{weapon} (4★)")

        time.sleep(0.3)

        # Download 10-star badge (main)
        if download_badge_image(weapon, variant=10, suffix="_main"):
            successful += 1
        else:
            failed += 1
            failed_weapons.append(f"{weapon} (10★)")

        # Be nice to the server
        time.sleep(0.3)

    print()
    print("=" * 60)
    print(f"Download complete:")
    print(f"  ✓ Successful: {successful}")
    print(f"  ✗ Failed: {failed}")
    print()

    if failed_weapons:
        print("Failed weapons:")
        for weapon in failed_weapons:
            print(f"  - {weapon}")
        print()

    # Create JSON database
    weapons_data = {
        'weapons': [
            {
                'id': clean_weapon_name(weapon),
                'name': weapon,
                'icon': f"/images/icons/splatoon_3/{clean_weapon_name(weapon)}.png",
                'icon_main': f"/images/icons/splatoon_3/{clean_weapon_name(weapon)}_main.png"
            }
            for weapon in SPLATOON_3_WEAPONS
            if os.path.exists(os.path.join(ICONS_DIR, f"{clean_weapon_name(weapon)}.png"))
        ]
    }

    json_path = 'splatoon3_weapons.json'
    with open(json_path, 'w', encoding='utf-8') as f:
        json.dump(weapons_data, f, indent=2, ensure_ascii=False)

    print(f"✓ Created weapon database: {json_path}")
    print(f"✓ Total weapons in database: {len(weapons_data['weapons'])}")
    print()
    print("Done!")

if __name__ == '__main__':
    main()
