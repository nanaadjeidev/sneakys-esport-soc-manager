-- Add cross-links between related help topics
-- trials.overview explicitly describes the full workflow so it should link to every sub-page
UPDATE help_topics
SET related_topics = '[
  {"slug": "trials.creating",   "label": "Creating a Trial"},
  {"slug": "trials.roles",      "label": "Team Roles and Character Mappings"},
  {"slug": "trials.signups",    "label": "Managing Sign-ups"},
  {"slug": "trials.pre-trial",  "label": "Pre-Trial Setup"},
  {"slug": "trials.templates",  "label": "Trial Templates"},
  {"slug": "trials.live",       "label": "Running a Live Trial"},
  {"slug": "trials.algorithm",  "label": "The Seeding Algorithm"},
  {"slug": "trials.editing",    "label": "Editing and Closing Trials"}
]'
WHERE slug = 'trials.overview';

-- trials.creating: pre-trial and live are the natural next steps after creation
UPDATE help_topics
SET related_topics = '[
  {"slug": "trials.roles",      "label": "Team Roles and Character Mappings"},
  {"slug": "trials.templates",  "label": "Trial Templates"},
  {"slug": "trials.signups",    "label": "Managing Sign-ups"},
  {"slug": "trials.pre-trial",  "label": "Pre-Trial Setup"},
  {"slug": "trials.live",       "label": "Running a Live Trial"}
]'
WHERE slug = 'trials.creating';

-- trials.templates: templates exist to feed the create trial flow
UPDATE help_topics
SET related_topics = '[
  {"slug": "trials.creating",   "label": "Creating a Trial"},
  {"slug": "trials.pre-trial",  "label": "Pre-Trial Setup"},
  {"slug": "trials.algorithm",  "label": "The Seeding Algorithm"}
]'
WHERE slug = 'trials.templates';

-- trials.signups: sign-ups are created during trial creation; next step is pre-trial
UPDATE help_topics
SET related_topics = '[
  {"slug": "trials.creating",   "label": "Creating a Trial"},
  {"slug": "trials.pre-trial",  "label": "Pre-Trial Setup"}
]'
WHERE slug = 'trials.signups';

-- trials.live: the seeding algorithm drives real-time ratings; editing/closing is the final step
UPDATE help_topics
SET related_topics = '[
  {"slug": "trials.pre-trial",  "label": "Pre-Trial Setup"},
  {"slug": "trials.algorithm",  "label": "The Seeding Algorithm"},
  {"slug": "trials.editing",    "label": "Editing and Closing Trials"}
]'
WHERE slug = 'trials.live';

-- trials.algorithm: rank bias is configured at creation; ratings accumulate during the live session
UPDATE help_topics
SET related_topics = '[
  {"slug": "trials.roles",      "label": "Team Roles and Character Mappings"},
  {"slug": "trials.pre-trial",  "label": "Pre-Trial Setup"},
  {"slug": "trials.creating",   "label": "Creating a Trial"},
  {"slug": "trials.live",       "label": "Running a Live Trial"}
]'
WHERE slug = 'trials.algorithm';

-- trials.editing: changes are made to settings created during trial creation; closing follows a live session
UPDATE help_topics
SET related_topics = '[
  {"slug": "trials.creating",   "label": "Creating a Trial"},
  {"slug": "trials.live",       "label": "Running a Live Trial"}
]'
WHERE slug = 'trials.editing';

-- scrims: browsing and captain pages are the two sides of the same board
UPDATE help_topics
SET related_topics = '[{"slug": "scrims.captain", "label": "Team Captains"}]'
WHERE slug = 'scrims.browsing';

UPDATE help_topics
SET related_topics = '[{"slug": "scrims.browsing", "label": "Browsing the Board"}]'
WHERE slug = 'scrims.captain';

-- getting-started: both guides reference the Members tab where committee access is managed
UPDATE help_topics
SET related_topics = '[
  {"slug": "members.committee",          "label": "Committee Members"},
  {"slug": "getting-started.committee-member", "label": "Getting Started as a Committee Member"}
]'
WHERE slug = 'getting-started.president';

UPDATE help_topics
SET related_topics = '[
  {"slug": "members.committee",       "label": "Committee Members"},
  {"slug": "getting-started.president", "label": "Getting Started as a President"}
]'
WHERE slug = 'getting-started.committee-member';

-- members.committee: president-only feature, point to the getting-started guide
UPDATE help_topics
SET related_topics = '[{"slug": "getting-started.president", "label": "Getting Started as a President"}]'
WHERE slug = 'members.committee';
