// Marvel Rivals hero roster with role classification

export interface MRHero {
  id: string;
  name: string;
  role: 'Vanguard' | 'Duelist' | 'Strategist';
  icon: string;
}

export const mrHeroes: MRHero[] = [
  // Vanguards
  { id: 'captain_america',  name: 'Captain America',  role: 'Vanguard',   icon: '/images/icons/marvel_rivals/captain_america.png' },
  { id: 'doctor_strange',   name: 'Doctor Strange',   role: 'Vanguard',   icon: '/images/icons/marvel_rivals/doctor_strange.png' },
  { id: 'groot',            name: 'Groot',            role: 'Vanguard',   icon: '/images/icons/marvel_rivals/groot.png' },
  { id: 'hulk',             name: 'Hulk',             role: 'Vanguard',   icon: '/images/icons/marvel_rivals/hulk.png' },
  { id: 'magneto',          name: 'Magneto',          role: 'Vanguard',   icon: '/images/icons/marvel_rivals/magneto.png' },
  { id: 'mister_fantastic', name: 'Mister Fantastic', role: 'Vanguard',   icon: '/images/icons/marvel_rivals/mister_fantastic.png' },
  { id: 'peni_parker',      name: 'Peni Parker',      role: 'Vanguard',   icon: '/images/icons/marvel_rivals/peni_parker.png' },
  { id: 'the_thing',        name: 'The Thing',        role: 'Vanguard',   icon: '/images/icons/marvel_rivals/the_thing.png' },
  { id: 'thor',             name: 'Thor',             role: 'Vanguard',   icon: '/images/icons/marvel_rivals/thor.png' },
  { id: 'venom',            name: 'Venom',            role: 'Vanguard',   icon: '/images/icons/marvel_rivals/venom.png' },
  // Duelists
  { id: 'angela',           name: 'Angela',           role: 'Duelist',    icon: '/images/icons/marvel_rivals/angela.png' },
  { id: 'black_panther',    name: 'Black Panther',    role: 'Duelist',    icon: '/images/icons/marvel_rivals/black_panther.png' },
  { id: 'black_widow',      name: 'Black Widow',      role: 'Duelist',    icon: '/images/icons/marvel_rivals/black_widow.png' },
  { id: 'blade',            name: 'Blade',            role: 'Duelist',    icon: '/images/icons/marvel_rivals/blade.png' },
  { id: 'daredevil',        name: 'Daredevil',        role: 'Duelist',    icon: '/images/icons/marvel_rivals/daredevil.png' },
  { id: 'deadpool',         name: 'Deadpool',         role: 'Duelist',    icon: '/images/icons/marvel_rivals/deadpool.png' },
  { id: 'elsa_bloodstone',  name: 'Elsa Bloodstone',  role: 'Duelist',    icon: '/images/icons/marvel_rivals/elsa_bloodstone.png' },
  { id: 'emma_frost',       name: 'Emma Frost',       role: 'Duelist',    icon: '/images/icons/marvel_rivals/emma_frost.png' },
  { id: 'gambit',           name: 'Gambit',           role: 'Duelist',    icon: '/images/icons/marvel_rivals/gambit.png' },
  { id: 'hawkeye',          name: 'Hawkeye',          role: 'Duelist',    icon: '/images/icons/marvel_rivals/hawkeye.png' },
  { id: 'hela',             name: 'Hela',             role: 'Duelist',    icon: '/images/icons/marvel_rivals/hela.png' },
  { id: 'human_torch',      name: 'Human Torch',      role: 'Duelist',    icon: '/images/icons/marvel_rivals/human_torch.png' },
  { id: 'iron_fist',        name: 'Iron Fist',        role: 'Duelist',    icon: '/images/icons/marvel_rivals/iron_fist.png' },
  { id: 'iron_man',         name: 'Iron Man',         role: 'Duelist',    icon: '/images/icons/marvel_rivals/iron_man.png' },
  { id: 'magik',            name: 'Magik',            role: 'Duelist',    icon: '/images/icons/marvel_rivals/magik.png' },
  { id: 'moon_knight',      name: 'Moon Knight',      role: 'Duelist',    icon: '/images/icons/marvel_rivals/moon_knight.png' },
  { id: 'namor',            name: 'Namor',            role: 'Duelist',    icon: '/images/icons/marvel_rivals/namor.png' },
  { id: 'phoenix',          name: 'Phoenix',          role: 'Duelist',    icon: '/images/icons/marvel_rivals/phoenix.png' },
  { id: 'psylocke',         name: 'Psylocke',         role: 'Duelist',    icon: '/images/icons/marvel_rivals/psylocke.png' },
  { id: 'rogue',            name: 'Rogue',            role: 'Duelist',    icon: '/images/icons/marvel_rivals/rogue.png' },
  { id: 'scarlet_witch',    name: 'Scarlet Witch',    role: 'Duelist',    icon: '/images/icons/marvel_rivals/scarlet_witch.png' },
  { id: 'spider_man',       name: 'Spider-Man',       role: 'Duelist',    icon: '/images/icons/marvel_rivals/spider_man.png' },
  { id: 'star_lord',        name: 'Star-Lord',        role: 'Duelist',    icon: '/images/icons/marvel_rivals/star_lord.png' },
  { id: 'storm',            name: 'Storm',            role: 'Duelist',    icon: '/images/icons/marvel_rivals/storm.png' },
  { id: 'the_punisher',     name: 'The Punisher',     role: 'Duelist',    icon: '/images/icons/marvel_rivals/the_punisher.png' },
  { id: 'white_fox',        name: 'White Fox',        role: 'Duelist',    icon: '/images/icons/marvel_rivals/white_fox.png' },
  { id: 'winter_soldier',   name: 'Winter Soldier',   role: 'Duelist',    icon: '/images/icons/marvel_rivals/winter_soldier.png' },
  { id: 'wolverine',        name: 'Wolverine',        role: 'Duelist',    icon: '/images/icons/marvel_rivals/wolverine.png' },
  // Strategists
  { id: 'adam_warlock',     name: 'Adam Warlock',     role: 'Strategist', icon: '/images/icons/marvel_rivals/adam_warlock.png' },
  { id: 'cloak_and_dagger', name: 'Cloak & Dagger',   role: 'Strategist', icon: '/images/icons/marvel_rivals/cloak_and_dagger.png' },
  { id: 'invisible_woman',  name: 'Invisible Woman',  role: 'Strategist', icon: '/images/icons/marvel_rivals/invisible_woman.png' },
  { id: 'jeff_the_land_shark', name: 'Jeff the Land Shark', role: 'Strategist', icon: '/images/icons/marvel_rivals/jeff_the_land_shark.png' },
  { id: 'loki',             name: 'Loki',             role: 'Strategist', icon: '/images/icons/marvel_rivals/loki.png' },
  { id: 'luna_snow',        name: 'Luna Snow',        role: 'Strategist', icon: '/images/icons/marvel_rivals/luna_snow.png' },
  { id: 'mantis',           name: 'Mantis',           role: 'Strategist', icon: '/images/icons/marvel_rivals/mantis.png' },
  { id: 'rocket_raccoon',   name: 'Rocket Raccoon',   role: 'Strategist', icon: '/images/icons/marvel_rivals/rocket_raccoon.png' },
  { id: 'squirrel_girl',    name: 'Squirrel Girl',    role: 'Strategist', icon: '/images/icons/marvel_rivals/squirrel_girl.png' },
  { id: 'ultron',           name: 'Ultron',           role: 'Strategist', icon: '/images/icons/marvel_rivals/ultron.png' },
];
