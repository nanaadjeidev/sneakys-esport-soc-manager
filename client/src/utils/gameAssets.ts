// Utility to get game-specific icons (weapons, heroes, champions, agents, operators)
import { WEAPONS, getWeaponsByIds } from '../types/weapons';
import { heroes } from '../types/overwatch';
import { champions } from '../types/league';
import { operators } from '../types/siege';
import { agents } from '../types/valorant';
import { mrHeroes, MRHero } from '../types/marvelrivals';

export interface GameAsset {
  id: string;
  name: string;
  icon: string;
  icon_main?: string; // Only used for Splatoon weapons
}

/**
 * Get assets (weapons, heroes, champions, etc.) by IDs for any game
 */
export function getAssetsByIds(ids: string[], game: string): GameAsset[] {
  switch (game) {
    case 'splatoon':
      return getWeaponsByIds(ids);

    case 'overwatch':
      return ids
        .map(id => heroes.find(hero => hero.id === id))
        .filter((asset): asset is GameAsset => asset !== undefined);

    case 'league':
      return ids
        .map(id => champions.find(champ => champ.id === id))
        .filter((asset): asset is GameAsset => asset !== undefined);

    case 'siege':
      return ids
        .map(id => operators.find(op => op.id === id))
        .filter((asset): asset is GameAsset => asset !== undefined);

    case 'valorant':
      return ids
        .map(id => agents.find(agent => agent.id === id))
        .filter((asset): asset is GameAsset => asset !== undefined);

    case 'marvel_rivals':
      return ids
        .map(id => mrHeroes.find(hero => hero.id === id))
        .filter((asset): asset is MRHero => asset !== undefined);

    default:
      return [];
  }
}
