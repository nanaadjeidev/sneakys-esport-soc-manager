#\!/usr/bin/env python3
# AI-GENERATED: This script was generated using Claude AI
# Purpose: Generate TypeScript weapons file from JSON

"""
Generate TypeScript weapons file from JSON
"""
import json

# Read JSON
with open('splatoon3_weapons.json', 'r', encoding='utf-8') as f:
    data = json.load(f)

# Generate TypeScript file
ts_content = '''// Splatoon 3 weapon definitions
// Auto-generated from splatoon3_weapons.json

export interface Weapon {
  id: string;
  name: string;
  icon: string;
  icon_main: string;
}

export const WEAPONS: Weapon[] = [
'''

for weapon in data['weapons']:
    ts_content += f'''  {{ id: "{weapon['id']}", name: "{weapon['name']}", icon: "{weapon['icon']}", icon_main: "{weapon['icon_main']}" }},\n'''

ts_content += '''];

// Helper function to get weapon by ID
export function getWeaponById(id: string): Weapon | undefined {
  return WEAPONS.find(weapon => weapon.id === id);
}

// Helper function to get multiple weapons by IDs
export function getWeaponsByIds(ids: string[]): Weapon[] {
  return ids.map(id => getWeaponById(id)).filter((weapon): weapon is Weapon => weapon !== undefined);
}
'''

# Write TypeScript file
with open('client/src/types/weapons.ts', 'w', encoding='utf-8') as f:
    f.write(ts_content)

print(f"✓ Generated TypeScript weapons file with {len(data['weapons'])} weapons")
print(f"✓ File: client/src/types/weapons.ts")
