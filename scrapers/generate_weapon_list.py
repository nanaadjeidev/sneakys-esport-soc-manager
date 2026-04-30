#\!/usr/bin/env python3
# AI-GENERATED: This script was generated using Claude AI
# Purpose: """Convert weapon filename to properly formatted display name"""

import os
import json

def format_weapon_name(filename):
    """Convert weapon filename to properly formatted display name"""
    # Remove file extension
    name = filename.replace(' (Splatoon 2).png', '').replace('.png', '')

    # Special formatting rules
    special_cases = {
        'n_zap': 'N-ZAP',
        'e_liter': 'E-Liter',
        'l_3': 'L-3',
        'h_3': 'H-3',
        'tri_slosher': 'Tri-Slosher',
        'mk_i': 'Mk I',
        'mk_ii': 'Mk II',
        'mk_iii': 'Mk III',
        'mg': 'MG',
        'pg': 'PG',
        'rg': 'RG',
        'jr': 'Jr.',
        'neo': 'Neo',
        'nouveau': 'Nouveau',
        'deco': 'Deco',
        'pro': 'Pro',
        'replica': 'Replica',
        'replicas': 'Replicas',
        'gal': 'Gal',
        'o_matic': '-o-matic',
    }

    # Handle specific patterns
    parts = name.split('_')
    formatted_parts = []

    i = 0
    while i < len(parts):
        part = parts[i]

        # Check for multi-word special cases
        if i < len(parts) - 1:
            two_word = f"{part}_{parts[i+1]}"
            if two_word in special_cases:
                formatted_parts.append(special_cases[two_word])
                i += 2
                continue
            # Check for three-word cases like bamboozler_14_mk
            if i < len(parts) - 2:
                three_word = f"{part}_{parts[i+1]}_{parts[i+2]}"
                if 'mk' in three_word and '14' in three_word:
                    # Special case for bamboozler 14 Mk I/II/III
                    formatted_parts.append(part.capitalize())
                    formatted_parts.append(parts[i+1])  # The number
                    formatted_parts.append(special_cases.get(f"mk_{parts[i+2]}", parts[i+2].upper()))
                    i += 3
                    continue

        # Single word processing
        if part in special_cases:
            formatted_parts.append(special_cases[part])
        elif part.isdigit():
            formatted_parts.append(part)
        else:
            formatted_parts.append(part.capitalize())

        i += 1

    result = ' '.join(formatted_parts)

    # Post-processing fixes
    result = result.replace('O -o-matic', '-o-matic')
    result = result.replace('Splat -o-matic', 'Splat-o-matic')
    result = result.replace('Sploosh -o-matic', 'Sploosh-o-matic')
    result = result.replace('Splash -o-matic', 'Splash-o-matic')
    result = result.replace('Jr.', 'Jr')

    return result

# Get all weapon files from splatoon2 folder
weapons_dir = '/home/sneaky/GitRepos/sneakys-esport-soc-manager/images/splatoon2'
weapon_files = sorted([f for f in os.listdir(weapons_dir) if f.endswith('.png')])

# Exclude Grizzco weapons
weapon_files = [f for f in weapon_files if not f.startswith('grizzco')]

# Generate weapon list
weapons = []
for filename in weapon_files:
    weapon_name = format_weapon_name(filename)
    weapon_id = filename.replace(' (Splatoon 2).png', '')

    weapons.append({
        'id': weapon_id,
        'name': weapon_name,
        'icon': f'/images/splatoon2/{filename}'
    })

# Output as JSON
output = {
    'weapons': weapons
}

# Save to file
with open('/home/sneaky/GitRepos/sneakys-esport-soc-manager/data/weapons.json', 'w') as f:
    json.dump(output, f, indent=2)

print(f"Generated {len(weapons)} weapons")
print("\nSample weapons:")
for weapon in weapons[:10]:
    print(f"  {weapon['name']} ({weapon['id']})")
