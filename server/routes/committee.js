/**
 * Committee Management Routes
 *
 * Thin index — mounts domain sub-routers with university scoping:
 */

import express from 'express';
import membersRouter from './committee/members.js';
import rolesRouter from './committee/roles.js';
import teamsRouter from './committee/teams.js';
import teamCategoriesRouter from './committee/team-categories.js';
import tasksRouter from './committee/tasks.js';
import trialsRouter from './committee/trials.js';
import trialsConductRouter from './committee/trials-conduct.js';
import trialsLiveRouter from './committee/trials-live.js';
import trialsSignupsRouter from './committee/trials-signups.js';
import pageRouter from './committee/page.js';
import welfareRouter from './committee/welfare.js';
import eventsRouter from './committee/events.js';
import discordRouter from './committee/discord.js';

const router = express.Router();

// Mount domain routers with the university ID prefix
// Monolith routes mostly start with /api/committee/:uni_id/...
router.use('/:uni_id', membersRouter);
router.use('/:uni_id', rolesRouter);
router.use('/:uni_id', teamsRouter);
router.use('/:uni_id', teamCategoriesRouter);
router.use('/:uni_id', tasksRouter);

// Page builder routes: config, sections, achievements, events, articles
router.use('/:uni_id', pageRouter);

// The monolith had GET /api/committee/:uni_id/page/events
// And also GET /api/committee/:uni_id/events
// We'll mount eventsRouter at both root and /page to be safe,
// or just ensure eventsRouter handles both if needed.
router.use('/:uni_id', eventsRouter);

// Trials have specific nested paths under /:uni_id/trials
router.use('/:uni_id/trials', trialsRouter);
router.use('/:uni_id/trials', trialsConductRouter);
router.use('/:uni_id/trials', trialsLiveRouter);
router.use('/:uni_id/trials', trialsSignupsRouter);

router.use('/:uni_id', welfareRouter);
router.use('/:uni_id', discordRouter);

export default router;
