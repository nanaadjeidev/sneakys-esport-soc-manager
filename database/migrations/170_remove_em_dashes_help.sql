-- Migration 170: Remove all em dashes from help topics (restructure sentences, no substitution)

-- trials.live: 8 em dashes
UPDATE help_topics SET
  intro = replace(intro,
    'in depth — this overview gives you the framework',
    'in depth. This overview gives you the framework'),
  steps = replace(replace(replace(replace(replace(replace(replace(
    steps::text,
    'casual ranking systems** — such as Splatoon — rank is a noisier signal',
    'casual ranking systems** (such as Splatoon), rank is a noisier signal'),
    'competitive ranking systems** — such as Rocket League — rank is a stronger signal',
    'competitive ranking systems** (such as Rocket League), rank is a stronger signal'),
    'there is no point running a trial — you could just sort by rank',
    'there is no point running a trial. You could just sort by rank'),
    '(40–60%) is appropriate — it prevents unreliable ratings',
    '(40–60%) is appropriate, as it prevents unreliable ratings'),
    'split the trial across multiple days — simply end the session',
    'split the trial across multiple days. Simply end the session'),
    'and rating between rounds — not just match time',
    'and rating between rounds, not just match time'),
    'without real players — use one to walk through',
    'without real players. Use one to walk through')::jsonb
WHERE slug = 'trials.live';

-- trials.pre-trial: 5 em dashes
UPDATE help_topics SET
  steps = replace(replace(replace(replace(replace(
    steps::text,
    'as a single group — useful when your game',
    'as a single group, which is useful when your game'),
    'The Live Session Interface]] — specifically the *Two session modes* section — for a detail',
    'The Live Session Interface]], specifically the *Two session modes* section, for a detail'),
    'considered a weaker signal — such as Splatoon — keep this value',
    'considered a weaker signal (such as Splatoon). Keep this value'),
    'competitive ranking systems — such as Rocket League — a moderate value',
    'competitive ranking systems (such as Rocket League), a moderate value'),
    'without running a trial at all — and that wastes your players',
    'without running a trial at all, which wastes your players')::jsonb
WHERE slug = 'trials.pre-trial';

-- trials.roles: 1 em dash
UPDATE help_topics SET
  steps = replace(
    steps::text,
    'into more than one role — for instance',
    'into more than one role. For instance')::jsonb
WHERE slug = 'trials.roles';
