// server/routes/admin/index.js
import express from 'express';
import uploadRouter from './upload.js';
import universitiesRouter from './universities.js';
import usersRouter from './users.js';
import premiumRouter from './premium.js';
import committeeRouter from './committee.js';
import teamsRouter from './teams.js';
import analyticsRouter from './analytics.js';
import charactersRouter from './characters.js';
import templatesRouter from './templates.js';
import backupsRouter from './backups.js';
import supportServerRouter from './support-server.js';
import scrimsAdminRouter from './scrims-admin.js';
import reverificationRouter from './reverification.js';
import changelogRouter from './changelog.js';
import helpAdminRouter from './help.js';

const router = express.Router();

// Mount all admin sub-routers (order mirrors original admin.js section order)
router.use('/', uploadRouter);
router.use('/', universitiesRouter);
router.use('/', usersRouter);
router.use('/', premiumRouter);
router.use('/', committeeRouter);
router.use('/', teamsRouter);
router.use('/', analyticsRouter);
router.use('/', charactersRouter);
router.use('/', templatesRouter);
router.use('/', backupsRouter);
router.use('/', supportServerRouter);
router.use('/', scrimsAdminRouter);
router.use('/', reverificationRouter);
router.use('/', changelogRouter);
router.use('/', helpAdminRouter);

export default router;
