/**
 * Admin Help Content Routes
 * CRUD for help_topics, mounted at /api/admin/help/...
 */

import express from 'express';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { createAuditLog } from '../../middleware/adminAuth.js';
import logger from '../../utils/logger.js';
import { ctx } from '../../utils/logContext.js';
import { sendError } from '../../utils/errorResponse.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const screenshotsDir = process.env.HELP_SCREENSHOTS_DIR
  ? path.resolve(process.env.HELP_SCREENSHOTS_DIR)
  : path.join(__dirname, '../../public/help-screenshots');

const screenshotUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, screenshotsDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, `screenshot-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
    },
  }),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = /jpeg|jpg|png|gif|webp/.test(path.extname(file.originalname).toLowerCase())
      && /image\//.test(file.mimetype);
    ok ? cb(null, true) : cb(new Error('Only image files are allowed'));
  },
});

const router = express.Router();

const StepSchema = z.object({
  title: z.string().min(1).max(300),
  description: z.string().min(1),
  screenshot_caption: z.string().max(300).optional(),
  image_url: z.string().max(1000).optional(),
});

const MathBlockSchema = z.object({
  heading: z.string().min(1).max(200),
  latex: z.string().min(1).max(2000),
  description: z.string().max(1000).default(''),
});

const RelatedTopicSchema = z.object({
  slug: z.string().min(1).max(200),
  label: z.string().min(1).max(300),
});

const TopicBody = z.object({
  slug: z.string().min(1).max(200).regex(/^[a-z0-9.-]+$/, 'Slug must be lowercase alphanumeric with dots or hyphens'),
  parent_slug: z.string().max(200).nullable().optional(),
  title: z.string().min(1).max(300),
  intro: z.string().max(5000).default(''),
  steps: z.array(StepSchema).default([]),
  tips: z.array(z.string().min(1).max(500)).default([]),
  math_blocks: z.array(MathBlockSchema).default([]),
  steps_label: z.string().max(100).nullable().optional(),
  related_topics: z.array(RelatedTopicSchema).default([]),
  sort_order: z.coerce.number().int().min(0).default(0),
  is_published: z.boolean().default(true),
});

const TopicIdParams = z.object({ id: z.coerce.number().int().positive() });

const ReorderBody = z.object({
  updates: z.array(z.object({
    id: z.coerce.number().int().positive(),
    sort_order: z.coerce.number().int().min(0),
  })),
});

/**
 * GET /api/admin/help/topics
 */
router.get('/help/topics', async (req, res) => {
  try {
    const result = await req.db.query(
      `SELECT id, slug, parent_slug, title, intro, steps, tips, math_blocks,
              steps_label, related_topics, sort_order, is_published, created_at, updated_at
       FROM help_topics
       ORDER BY sort_order ASC, id ASC`,
    );
    res.json({ topics: result.rows });
  } catch (error) {
    logger.error('admin.help.list_failed', ctx(req, { error: error?.message }));
    sendError(res, 500, 'Failed to fetch help topics');
  }
});

/**
 * POST /api/admin/help/topics
 */
router.post('/help/topics', validate(TopicBody), async (req, res) => {
  const { slug, parent_slug, title, intro, steps, tips, math_blocks, steps_label, related_topics, sort_order, is_published } = req.body;
  try {
    if (parent_slug) {
      const parent = await req.db.query('SELECT slug FROM help_topics WHERE slug = $1', [parent_slug]);
      if (parent.rowCount === 0) return sendError(res, 400, 'Parent topic not found');
    }

    const result = await req.db.query(
      `INSERT INTO help_topics (slug, parent_slug, title, intro, steps, tips, math_blocks, steps_label, related_topics, sort_order, is_published)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7::jsonb, $8, $9::jsonb, $10, $11)
       RETURNING *`,
      [slug, parent_slug ?? null, title, intro, JSON.stringify(steps), JSON.stringify(tips), JSON.stringify(math_blocks), steps_label ?? null, JSON.stringify(related_topics), sort_order, is_published],
    );

    await createAuditLog(req, 'admin.help.topic_created', { slug });
    logger.info('admin.help.topic_created', ctx(req, { slug }));
    res.status(201).json({ topic: result.rows[0] });
  } catch (error) {
    if (error.code === '23505') return sendError(res, 409, 'A topic with that slug already exists');
    logger.error('admin.help.create_failed', ctx(req, { error: error?.message }));
    sendError(res, 500, 'Failed to create help topic');
  }
});

/**
 * PUT /api/admin/help/topics/:id
 */
router.put('/help/topics/:id', validate(TopicIdParams, 'params'), validate(TopicBody), async (req, res) => {
  const { id } = req.params;
  const { slug, parent_slug, title, intro, steps, tips, math_blocks, steps_label, related_topics, sort_order, is_published } = req.body;
  try {
    if (parent_slug) {
      const parent = await req.db.query('SELECT slug FROM help_topics WHERE slug = $1', [parent_slug]);
      if (parent.rowCount === 0) return sendError(res, 400, 'Parent topic not found');
    }

    const result = await req.db.query(
      `UPDATE help_topics
       SET slug = $1, parent_slug = $2, title = $3, intro = $4,
           steps = $5::jsonb, tips = $6::jsonb, math_blocks = $7::jsonb,
           steps_label = $8, related_topics = $9::jsonb,
           sort_order = $10, is_published = $11, updated_at = NOW()
       WHERE id = $12
       RETURNING *`,
      [slug, parent_slug ?? null, title, intro, JSON.stringify(steps), JSON.stringify(tips), JSON.stringify(math_blocks), steps_label ?? null, JSON.stringify(related_topics), sort_order, is_published, id],
    );

    if (result.rowCount === 0) return sendError(res, 404, 'Topic not found');

    await createAuditLog(req, 'admin.help.topic_updated', { id, slug });
    logger.info('admin.help.topic_updated', ctx(req, { id, slug }));
    res.json({ topic: result.rows[0] });
  } catch (error) {
    if (error.code === '23505') return sendError(res, 409, 'A topic with that slug already exists');
    logger.error('admin.help.update_failed', ctx(req, { error: error?.message }));
    sendError(res, 500, 'Failed to update help topic');
  }
});

/**
 * DELETE /api/admin/help/topics/:id
 */
router.delete('/help/topics/:id', validate(TopicIdParams, 'params'), async (req, res) => {
  const { id } = req.params;
  try {
    const topic = await req.db.query('SELECT slug FROM help_topics WHERE id = $1', [id]);
    if (topic.rowCount === 0) return sendError(res, 404, 'Topic not found');

    await req.db.query('DELETE FROM help_topics WHERE id = $1', [id]);

    await createAuditLog(req, 'admin.help.topic_deleted', { id, slug: topic.rows[0].slug });
    logger.info('admin.help.topic_deleted', ctx(req, { id }));
    res.json({ message: 'Topic deleted' });
  } catch (error) {
    logger.error('admin.help.delete_failed', ctx(req, { error: error?.message }));
    sendError(res, 500, 'Failed to delete help topic');
  }
});

/**
 * POST /api/admin/help/screenshot
 * Upload a screenshot image for a help step. Returns { url } for storing in step.image_url.
 */
router.post('/help/screenshot', (req, res) => {
  screenshotUpload.single('screenshot')(req, res, async (err) => {
    if (err) return sendError(res, 400, err.message ?? 'Upload failed');
    if (!req.file) return sendError(res, 400, 'No file uploaded');

    const url = `/public/help-screenshots/${req.file.filename}`;
    logger.info('admin.help.screenshot_uploaded', ctx(req, { filename: req.file.filename }));
    res.json({ url });
  });
});

/**
 * PATCH /api/admin/help/topics/reorder
 */
router.patch('/help/topics/reorder', validate(ReorderBody), async (req, res) => {
  const { updates } = req.body;
  try {
    await req.db.query('BEGIN');
    for (const { id, sort_order } of updates) {
      await req.db.query(
        'UPDATE help_topics SET sort_order = $1, updated_at = NOW() WHERE id = $2',
        [sort_order, id],
      );
    }
    await req.db.query('COMMIT');
    res.json({ message: 'Reordered' });
  } catch (error) {
    await req.db.query('ROLLBACK');
    logger.error('admin.help.reorder_failed', ctx(req, { error: error?.message }));
    sendError(res, 500, 'Failed to reorder topics');
  }
});

export default router;
