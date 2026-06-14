-- Remove all em dashes from help_topics JSONB content.
-- Strategy: cast JSONB to text, replace, cast back. Safe because the target
-- strings are unique within their respective columns.

-- trials.live.autoassign — steps
UPDATE help_topics
SET steps = replace(
              replace(
                steps::text,
                'Changes are **local** — nothing is applied to the live session until you click **Save**.',
                'Changes are **local**: nothing is applied to the live session until you click **Save**.'
              ),
              'in average skill — 100 % means perfectly even',
              'in average skill: 100 % means perfectly even'
            )::jsonb
WHERE slug = 'trials.live.autoassign'
  AND steps::text LIKE '%—%';

-- Fix the second em dash in step 5 (separate pass to keep each replace readable)
UPDATE help_topics
SET steps = replace(
              steps::text,
              'distributed between the teams — a mismatch',
              'distributed between the teams. A mismatch'
            )::jsonb
WHERE slug = 'trials.live.autoassign'
  AND steps::text LIKE '%—%';

-- trials.live.autoassign — math_blocks
UPDATE help_topics
SET math_blocks = replace(
                    replace(
                      math_blocks::text,
                      'across teams — each 0.1 difference',
                      'across teams: each 0.1 difference'
                    ),
                    'on average — independent of which team they are on',
                    'on average, independent of which team they are on'
                  )::jsonb
WHERE slug = 'trials.live.autoassign'
  AND math_blocks::text LIKE '%—%';

-- trials.algorithm — math_blocks
UPDATE help_topics
SET math_blocks = replace(
                    replace(
                      replace(
                        replace(
                          replace(
                            replace(
                              math_blocks::text,
                              'single-game randomness — even a highly rated player',
                              'single-game randomness: even a highly rated player'
                            ),
                            'won by a big margin — unsurprising',
                            'won by a big margin (unsurprising)'
                          ),
                          'the underdogs won — very surprising',
                          'the underdogs won (very surprising)'
                        ),
                        'Rating update — winners',
                        'Rating update: winners'
                      ),
                      'Rating update — losers',
                      'Rating update: losers'
                    ),
                    'the symmetric update — mu falls',
                    'the symmetric update: mu falls'
                  )::jsonb
WHERE slug = 'trials.algorithm'
  AND math_blocks::text LIKE '%—%';
