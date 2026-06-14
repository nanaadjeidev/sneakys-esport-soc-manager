/**
 * Committee Management Routes
 *
 * Thin index - mounts domain sub-routers with university scoping:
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
import trialsDemoRouter from './committee/trials-demo.js';
import pageRouter from './committee/page.js';
import welfareRouter from './committee/welfare.js';
import eventsRouter from './committee/events.js';
import meetingsRouter from './committee/meetings.js';
import discordRouter from './committee/discord.js';
import mailRouter from './committee/mail.js';

const router = express.Router();

// Block all committee access when the university is disabled
router.param('uni_id', async (req, res, next, uni_id) => {
  try {
    const result = await req.db.query(
      'SELECT is_disabled FROM university WHERE uni_id = $1',
      [uni_id]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'University not found' });
    if (result.rows[0].is_disabled) {
      return res.status(403).json({ error: 'university_disabled' });
    }
    next();
  } catch (err) {
    next(err);
  }
});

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
router.use('/:uni_id', meetingsRouter);

// Trials have specific nested paths under /:uni_id/trials
// Demo router must be mounted before the main trials router so /demo/* paths
// are matched before the /:trial_session_id param routes.
router.use('/:uni_id/trials/demo', trialsDemoRouter);
router.use('/:uni_id/trials', trialsRouter);
router.use('/:uni_id/trials', trialsConductRouter);
router.use('/:uni_id/trials', trialsLiveRouter);
router.use('/:uni_id/trials', trialsSignupsRouter);

router.use('/:uni_id', welfareRouter);
router.use('/:uni_id', discordRouter);
router.use('/:uni_id', mailRouter);

export default router;
