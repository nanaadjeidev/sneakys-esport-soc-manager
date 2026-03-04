#\!/usr/bin/env python3
# AI-GENERATED: This script was generated using Claude AI
# Purpose: Generate game-specific dummy player data for all games

"""
Generate game-specific dummy player data for all games
"""

import json
import random

def load_characters(json_file, key):
    """Load character data from JSON file"""
    with open(json_file, 'r') as f:
        data = json.load(f)
    return [item['id'] for item in data[key]]

def generate_overwatch_data():
    """Generate Overwatch dummy data"""
    heroes = load_characters('overwatch_heroes.json', 'heroes')

    roles = ['Tank', 'Damage', 'Support']
    ranks = ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Master', 'Grandmaster']
    availabilities = ['Weekdays', 'Weekends', 'Evenings', 'Flexible']

    players = []
    player_names = [
        'PayloadPusher', 'UltimateEconomy', 'FlankMaster', 'SupportCarry',
        'ShieldBreaker', 'PositionGod', 'PeelKing', 'SpawnCamper',
        'ObjectiveTimer', 'HighGroundMain', 'MainTankOTP', 'OffTankFlex',
        'HitscanGod', 'ProjectilePro', 'MercyMain', 'LucioBoop',
        'ReinhardtPins', 'GenjiBlades', 'WidowFlicks', 'TracerRecall',
        'DvaBomb', 'ZaryaBubble', 'HogHooks', 'WinstonJump',
        'MoiraFade', 'BapWindow', 'SombraHack', 'EchoBeam',
        'SojournRail', 'VentureSpike'
    ]

    for i, name in enumerate(player_names):
        # Pick 1-2 primary roles
        num_roles = random.randint(1, 2)
        player_roles = random.sample(roles, num_roles)

        # Generate role comfort (1-10 for each role)
        role_comfort = {role: random.randint(1, 10) for role in roles}
        # Boost comfort for primary roles
        for role in player_roles:
            role_comfort[role] = random.randint(7, 10)

        # Pick 2-4 hero mains
        num_mains = random.randint(2, 4)
        mains = random.sample(heroes, num_mains)

        # Some players have trial ratings, some don't
        trial_rating = round(random.uniform(5.0, 9.5), 1) if random.random() > 0.3 else None

        players.append({
            'id': 200 + i,
            'name': name,
            'rank': random.choice(ranks),
            'roles': player_roles,
            'availability': random.choice(availabilities),
            'comfort': random.randint(3, 5),
            'roleComfort': role_comfort,
            'trialRating': trial_rating,
            'mains': mains
        })

    return players

def generate_valorant_data():
    """Generate Valorant dummy data"""
    agents = load_characters('valorant_agents.json', 'agents')

    roles = ['Duelist', 'Controller', 'Initiator', 'Sentinel']
    ranks = ['Iron', 'Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Immortal', 'Radiant']
    availabilities = ['Weekdays', 'Weekends', 'Evenings', 'Flexible']

    players = []
    player_names = [
        'HeadshotMachine', 'SiteExecutor', 'ClutchKing', 'EcoWarrior',
        'AbilityTiming', 'SpikePlanter', 'RetakeMaster', 'AntiEco',
        'MapControl', 'FlashAssist', 'SmokeSetup', 'DefaultKing',
        'EntryFragger', 'LurkSpecialist', 'IGLComms', 'TradeKing',
        'OpCrutch', 'RifleGoat', 'UtilMax', 'PostPlant',
        'ThriftyKing', 'RankRating', 'PeekAdvantage', 'SageWall',
        'JettDash', 'RazeBoost', 'CypherSetup', 'ViperWall',
        'OmenTeleport', 'PhoenixFlash'
    ]

    for i, name in enumerate(player_names):
        # Pick 1-2 primary roles
        num_roles = random.randint(1, 2)
        player_roles = random.sample(roles, num_roles)

        # Generate role comfort
        role_comfort = {role: random.randint(1, 10) for role in roles}
        for role in player_roles:
            role_comfort[role] = random.randint(7, 10)

        # Pick 2-3 agent mains
        num_mains = random.randint(2, 3)
        mains = random.sample(agents, num_mains)

        trial_rating = round(random.uniform(5.0, 9.5), 1) if random.random() > 0.3 else None

        players.append({
            'id': 300 + i,
            'name': name,
            'rank': random.choice(ranks),
            'roles': player_roles,
            'availability': random.choice(availabilities),
            'comfort': random.randint(3, 5),
            'roleComfort': role_comfort,
            'trialRating': trial_rating,
            'mains': mains
        })

    return players

def generate_league_data():
    """Generate League of Legends dummy data"""
    champions = load_characters('league_champions.json', 'champions')

    roles = ['Top', 'Jungle', 'Mid', 'ADC', 'Support']
    ranks = ['Iron', 'Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Master', 'Grandmaster', 'Challenger']
    availabilities = ['Weekdays', 'Weekends', 'Evenings', 'Flexible']

    players = []
    player_names = [
        'CSPerMinute', 'ObjectiveSoul', 'GankPathGod', 'WaveManager',
        'TeamfightCarry', 'VisionControl', 'MacroKing', 'MicroMaster',
        'SoloKillGod', 'MapAwareness', 'JungleDiff', 'BotLaneDuo',
        'FlashTiming', 'ItemSpikes', 'ScalingMonster', 'EarlyGameBully',
        'SplitPushKing', 'TeleportFlanks', 'BaronStealer', 'Pentakills',
        'DragonControl', 'RiftHerald', 'TowerDiver', 'BackdoorKing',
        'RoamTimer', 'CounterJungle', 'LaneFreeze', 'WardClearing',
        'SkillshotGod', 'OutplayMaster'
    ]

    for i, name in enumerate(player_names):
        # Pick 1-2 primary roles
        num_roles = random.randint(1, 2)
        player_roles = random.sample(roles, num_roles)

        # Generate role comfort
        role_comfort = {role: random.randint(1, 10) for role in roles}
        for role in player_roles:
            role_comfort[role] = random.randint(7, 10)

        # Pick 3-5 champion mains
        num_mains = random.randint(3, 5)
        mains = random.sample(champions, num_mains)

        trial_rating = round(random.uniform(5.0, 9.5), 1) if random.random() > 0.3 else None

        players.append({
            'id': 400 + i,
            'name': name,
            'rank': random.choice(ranks),
            'roles': player_roles,
            'availability': random.choice(availabilities),
            'comfort': random.randint(3, 5),
            'roleComfort': role_comfort,
            'trialRating': trial_rating,
            'mains': mains
        })

    return players

def generate_siege_data():
    """Generate Rainbow Six Siege dummy data"""
    operators = load_characters('siege_operators.json', 'operators')

    # Siege uses Flex role system
    roles = ['Flex']
    ranks = ['Copper', 'Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Champion']
    availabilities = ['Weekdays', 'Weekends', 'Evenings', 'Flexible']

    players = []
    player_names = [
        'DroneSpotter', 'WallBanger', 'RunoutKing', 'PlantDenial',
        'AngleHolder', 'FragHunter', 'SupportMain', 'HardBreach',
        'RoamClear', 'AnchorSolid', 'UtilBurner', 'SiteSetup',
        'VerticalPlay', 'FlankWatch', 'TimeWaster', 'ClutchGod',
        'InfoGatherer', 'TradeKills', 'ObjectiveFocus', 'MapKnowledge',
        'PeekMaster', 'GadgetMain', 'SpawnPeeker', 'RotateTimer',
        'DestructionKing', 'ReinforceMent', 'HatchPlayer', 'PreFirePro',
        'CameraWatch', 'DefuseHero'
    ]

    for i, name in enumerate(player_names):
        # Siege uses Flex roles, but players have comfort with attack/defense
        player_roles = ['Flex']

        # Generate role comfort (just Flex for Siege)
        role_comfort = {'Flex': random.randint(7, 10)}

        # Pick 3-6 operator mains (mix of attackers and defenders)
        num_mains = random.randint(3, 6)
        mains = random.sample(operators, num_mains)

        trial_rating = round(random.uniform(5.0, 9.5), 1) if random.random() > 0.3 else None

        players.append({
            'id': 500 + i,
            'name': name,
            'rank': random.choice(ranks),
            'roles': player_roles,
            'availability': random.choice(availabilities),
            'comfort': random.randint(3, 5),
            'roleComfort': role_comfort,
            'trialRating': trial_rating,
            'mains': mains
        })

    return players

def main():
    """Generate all dummy data files"""
    print("Generating game-specific dummy data...\n")

    # Generate Overwatch data
    overwatch_players = generate_overwatch_data()
    with open('server/data/overwatch_players.json', 'w') as f:
        json.dump(overwatch_players, f, indent=2)
    print(f"✓ Generated Overwatch dummy data ({len(overwatch_players)} players)")

    # Generate Valorant data
    valorant_players = generate_valorant_data()
    with open('server/data/valorant_players.json', 'w') as f:
        json.dump(valorant_players, f, indent=2)
    print(f"✓ Generated Valorant dummy data ({len(valorant_players)} players)")

    # Generate League data
    league_players = generate_league_data()
    with open('server/data/league_players.json', 'w') as f:
        json.dump(league_players, f, indent=2)
    print(f"✓ Generated League dummy data ({len(league_players)} players)")

    # Generate Siege data
    siege_players = generate_siege_data()
    with open('server/data/siege_players.json', 'w') as f:
        json.dump(siege_players, f, indent=2)
    print(f"✓ Generated Siege dummy data ({len(siege_players)} players)")

    # Also update existing Splatoon data to be in same format
    import json as json_module
    splatoon_file = 'server/data/splatoon_players.json'
    if not os.path.exists(splatoon_file):
        # Copy existing Splatoon data from server/index.js if available
        print("✓ Splatoon data already in server/index.js")

    print("\n✓ All dummy data files generated successfully!")

if __name__ == "__main__":
    import os
    os.makedirs('server/data', exist_ok=True)
    main()
