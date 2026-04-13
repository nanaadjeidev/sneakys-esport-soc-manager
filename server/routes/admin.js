/**
 * Admin Routes
 *
 * All routes in this file require platform admin access.
 * Protected by requirePlatformAdmin middleware in server/index.js
 */

import express from 'express';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import os from 'node:os';
import { statfs, unlink } from 'node:fs/promises';
import { validate } from '../middleware/validate.js';
import { createAuditLog, requirePlatformAdmin } from '../middleware/adminAuth.js';
import { sendEmailIfPreferred, buildReportReceivedEmail } from '../utils/email.js';
import logger from '../utils/logger.js';
import { ctx } from '../utils/logContext.js';
import { runBackup } from '../utils/backup.js';
import {
  isAcademicEmailDomain,
  normalizeEmailDomains,
  parseEmailDomainsInput,
} from '../utils/universityEmailDomains.js';

const router = express.Router();

// --- Config ---

// --- Schemas ---

const IdParams = z.object({ id: z.coerce.number().int().positive() });
const UserIdParams = z.object({ user_id: z.coerce.number().int().positive() });
const UniIdParams = z.object({ uni_id: z.coerce.number().int().positive() });
const RoleIdParams = z.object({ role_id: z.coerce.number().int().positive() });
const PermissionIdParams = z.object({ permission_id: z.coerce.number().int().positive() });
const TeamIdParams = z.object({ team_id: z.coerce.number().int().positive() });
const GameIdParams = z.object({ game_id: z.coerce.number().int().positive() });
const CharacterIdParams = z.object({ character_id: z.coerce.number().int().positive() });
const ReportIdParams = z.object({ report_id: z.coerce.number().int().positive() });

// --- Backup schemas ---
const BackupIdParams = z.object({ id: z.coerce.number().int().positive() });
const TriggerBackupBody = z.object({});

// --- Changelog schemas ---
const ChangelogIdParams = z.object({ changelog_id: z.coerce.number().int().positive() });
const ChangelogBody = z.object({
  version: z.string().min(1).max(50),
  title: z.string().min(1).max(200),
  content: z.string().min(1),
});

const normalisedString = () => z.string().transform((value) => value.trim());
const optionalNullableTrimmedString = () => z.string().transform((value) => value.trim()).optional().nullable();
const normalisedDomainSchema = z.string().transform((value) => value.trim().toLowerCase().replace(/^@+/, ''));
const emailDomainsSchema = z.preprocess(
  (value) => {
    if (value === undefined || value === null) return value;
    return parseEmailDomainsInput(value);
  },
  z.array(normalisedDomainSchema).min(1, 'At least one email domain is required')
);

const UniversityBaseBody = z.object({
  uni_name: normalisedString().pipe(z.string().min(1)),
  email_domain: normalisedDomainSchema.optional(),
  email_domains: emailDomainsSchema.optional(),
  logo_url: optionalNullableTrimmedString(),
  society_name: optionalNullableTrimmedString(),
  url_slug: normalisedString().pipe(z.string().min(3).max(100)).optional(),
  open_enrollment: z.boolean().optional(),
  president_discord_id: optionalNullableTrimmedString(),
});

const UniversityBody = UniversityBaseBody.superRefine((body, ctx) => {
  const domains = body.email_domains ?? (body.email_domain ? [body.email_domain] : []);

  if (!body.open_enrollment && domains.length === 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['email_domains'],
      message: 'At least one email domain is required unless open enrollment is enabled',
    });
  }

  if (body.email_domain && body.email_domains && !body.email_domains.includes(body.email_domain)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['email_domain'],
      message: 'Primary email domain must also be included in email_domains',
    });
  }

  if (!body.open_enrollment) {
    const invalidDomain = domains.find((domain) => !isAcademicEmailDomain(domain));
    if (invalidDomain) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['email_domains'],
        message: `Invalid academic email domain: ${invalidDomain}`,
      });
    }
  }
});

const UniversityUpdateBody = UniversityBaseBody.partial().superRefine((body, ctx) => {
  if (body.email_domain && body.email_domains && !body.email_domains.includes(body.email_domain)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['email_domain'],
      message: 'Primary email domain must also be included in email_domains',
    });
  }

  if (body.open_enrollment === false) {
    const domains = body.email_domains ?? (body.email_domain ? [body.email_domain] : []);
    if (domains.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['email_domains'],
        message: 'Provide at least one email domain when disabling open enrollment',
      });
    }
  }

  if (body.open_enrollment !== true) {
    const domains = body.email_domains ?? (body.email_domain ? [body.email_domain] : []);
    const invalidDomain = domains.find((domain) => !isAcademicEmailDomain(domain));
    if (invalidDomain) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['email_domains'],
        message: `Invalid academic email domain: ${invalidDomain}`,
      });
    }
  }
});

const GrantBody = z.object({ grant: z.boolean() });

const UserAlumniBody = z.object({ is_alumni: z.boolean() });

const SetStudentEmailBody = z.object({
  university_email: z.string().trim().toLowerCase().email('Must be a valid email address').max(255),
  uni_id: z.coerce.number().int().positive(),
});

const ChangeEmailBody = z.object({
  university_email: z.string().trim().toLowerCase().email('Must be a valid email address').max(255),
});

const UserUniversityBody = z.object({
  uni_id: z.coerce.number().int().positive().nullable(),
});

const AssignManagerBody = z.object({
  uni_id: z.coerce.number().int().positive(),
});

const SecondaryUniBody = z.object({
  secondary_uni_id: z.coerce.number().int().positive().nullable(),
});

const CommitteeEndBody = z.object({
  user_id: z.coerce.number().int().positive(),
  role_id: z.coerce.number().int().positive(),
});

const CommitteeRoleBody = z.object({
  role_name: z.string().min(1),
  role_description: z.string().optional().nullable(),
  role_order: z.coerce.number().int().optional(),
  is_president: z.boolean().optional(),
});

const PermissionBody = z.object({
  permission_type: z.string().min(1),
  game_id: z.coerce.number().int().optional().nullable(),
});

const AssignRoleBody = z.object({
  user_id: z.coerce.number().int().positive(),
  role_id: z.coerce.number().int().positive(),
});

const TeamBody = z.object({
  team_name: z.string().min(1),
  nse_link: z.string().url().or(z.string().length(0)).optional().nullable(),
  nuel_link: z.string().url().or(z.string().length(0)).optional().nullable(),
  uni_id: z.coerce.number().int().positive(),
  game_id: z.coerce.number().int().positive(),
  captain_id: z.coerce.number().int().optional().nullable(),
  team_rating: z.coerce.number().int().optional().nullable(),
});

const TeamUpdateBody = TeamBody.partial();

const TeamActiveBody = z.object({ is_active: z.boolean() });

const CharacterBody = z.object({
  character_name: z.string().min(1),
  character_type: z.string().optional().nullable(),
  icon_url: z.string().optional().nullable(),
  display_order: z.coerce.number().int().optional(),
});

const CharacterUpdateBody = CharacterBody.partial().extend({
  is_active: z.boolean().optional(),
});

const ReportUpdateBody = z.object({
  status: z.enum(['open', 'reviewing', 'resolved', 'dismissed']),
  resolution_note: z.string().optional().nullable(),
});

const TemplateFlagsBody = z.object({
  is_official: z.boolean().optional(),
  is_featured: z.boolean().optional(),
});

// --- Config ---

// Get __dirname equivalent in ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const BACKUPS_DIR = process.env.BACKUPS_DIR
  || path.resolve(__dirname, '../backups');

// Configure multer for file uploads
const logosDir = process.env.LOGOS_DIR
  ? path.resolve(process.env.LOGOS_DIR)
  : path.join(__dirname, '../public/logos');

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, logosDir);
  },
  filename: (req, file, cb) => {
    // Generate unique filename: timestamp-originalname
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    const nameWithoutExt = path.basename(file.originalname, ext);
    cb(null, nameWithoutExt + '-' + uniqueSuffix + ext);
  }
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB limit
  },
  fileFilter: (req, file, cb) => {
    // Accept images only
    const allowedTypes = /jpeg|jpg|png|gif|svg|webp/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);

    if (mimetype && extname) {
      return cb(null, true);
    } else {
      cb(new Error('Only image files are allowed!'));
    }
  }
});

// Helper function to get client IP address
const getClientIp = (req) => {
  return req.headers['x-forwarded-for']?.split(',')[0] ||
    req.socket.remoteAddress ||
    req.ip;
};

function resolveUniversityDomains(body, { isUpdate = false, fallbackDomain } = {}) {
  const hasEmailDomains = body.email_domains !== undefined;
  const hasEmailDomain = body.email_domain !== undefined;

  if (!hasEmailDomains && !hasEmailDomain) {
    return isUpdate ? null : normalizeEmailDomains(fallbackDomain ? [fallbackDomain] : []);
  }

  const parsedDomains = hasEmailDomains
    ? parseEmailDomainsInput(body.email_domains)
    : parseEmailDomainsInput(body.email_domain);

  if (parsedDomains.length > 0) {
    return parsedDomains;
  }

  if (body.open_enrollment === true && fallbackDomain) {
    return [fallbackDomain];
  }

  return [];
}

async function findConflictingUniversityDomains(db, emailDomains, excludeUniId = null) {
  if (emailDomains.length === 0) {
    return null;
  }

  const result = await db.query(
    `SELECT uni_id, uni_name,
            ARRAY(
              SELECT domain
              FROM unnest(email_domains) AS domain
              WHERE domain = ANY($1::varchar[])
            ) AS conflicting_domains
     FROM University
     WHERE ($2::int IS NULL OR uni_id != $2)
       AND EXISTS (
         SELECT 1
         FROM unnest(email_domains) AS domain
         WHERE domain = ANY($1::varchar[])
       )
     LIMIT 1`,
    [emailDomains, excludeUniId]
  );

  return result.rows[0] || null;
}

// ============================================================================
// FILE UPLOAD
// ============================================================================

/**
 * POST /api/admin/upload/logo
 * Upload a university logo
 */
router.post('/upload/logo', (req, res, next) => {
  // Use multer middleware
  upload.single('logo')(req, res, async (err) => {
    if (err) {
      // Pass error to error handling middleware
      return next(err);
    }

    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded' });
      }

      // Return the path that will be stored in the database
      const logoPath = `/public/logos/${req.file.filename}`;

      // Create audit log
      await createAuditLog(req.db, {
        adminUserId: req.adminUser.userId,
        actionType: 'upload_logo',
        actionDetails: { filename: req.file.filename, path: logoPath },
        ipAddress: getClientIp(req)
      });

      res.json({
        success: true,
        path: logoPath,
        filename: req.file.filename
      });
    } catch (error) {
      logger.error('admin.university.logo_upload_failed', ctx(req, { event: 'admin.university.logo_upload_failed', error: error.message }));
      res.status(500).json({ error: 'Failed to upload logo', message: error.message });
    }
  });
});

// ============================================================================
// UNIVERSITIES MANAGEMENT
// ============================================================================

/**
 * GET /api/admin/universities
 * List all universities with statistics
 */
router.get('/universities', async (req, res) => {
  try {
    const result = await req.db.query(`
      SELECT
        uni_id,
        uni_name,
        society_name,
        email_domain,
        email_domains,
        logo_url,
        url_slug,
        open_enrollment,
        president_discord_id,
        is_premium,
        premium_since,
        is_hidden,
        is_disabled,
        created_at,
        (SELECT COUNT(*) FROM "User" WHERE "User".uni_id = University.uni_id) as member_count,
        (SELECT COUNT(*) FROM Team WHERE Team.uni_id = University.uni_id) as team_count,
        (SELECT COUNT(DISTINCT ucr.user_id)
         FROM UserCommitteeRole ucr
         JOIN CommitteeRole cr ON ucr.role_id = cr.role_id
         WHERE cr.uni_id = University.uni_id AND ucr.is_active = TRUE) as committee_count
      FROM University
      ORDER BY uni_name ASC
    `);

    res.json({ universities: result.rows });
  } catch (error) {
    logger.error('admin.universities.fetch_failed', ctx(req, { event: 'admin.universities.fetch_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to fetch universities' });
  }
});

/**
 * POST /api/admin/universities
 * Add a new university
 */
router.post('/universities', validate(UniversityBody), async (req, res) => {
  const { uni_name, logo_url, society_name, url_slug, open_enrollment, president_discord_id } = req.body;
  const isOpenEnrollment = open_enrollment === true;

  let finalSlug = url_slug;
  if (!finalSlug) {
    finalSlug = uni_name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  }

  const placeholderDomain = `open-${finalSlug}`;
  const emailDomains = resolveUniversityDomains(req.body, { fallbackDomain: placeholderDomain });

  if (!isOpenEnrollment && emailDomains.length === 0) {
    return res.status(400).json({
      error: 'Missing required fields',
      required: ['email_domains']
    });
  }

  try {
    // Validate url_slug format
    const slug_regex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
    if (!slug_regex.test(finalSlug) || finalSlug.length < 3 || finalSlug.length > 100) {
      return res.status(400).json({
        error: 'Invalid url_slug format',
        message: 'URL slug must be 3-100 characters, lowercase alphanumeric with hyphens, and cannot start/end with hyphen',
        generated_slug: finalSlug
      });
    }

    if (!isOpenEnrollment) {
      const invalidDomain = emailDomains.find((domain) => !isAcademicEmailDomain(domain));
      if (invalidDomain) {
        return res.status(400).json({
          error: 'Invalid email domain format',
          message: `Domain "${invalidDomain}" is not a recognised academic domain`,
        });
      }
    }

    const conflictingUniversity = await findConflictingUniversityDomains(req.db, emailDomains);
    if (conflictingUniversity) {
      return res.status(409).json({
        error: 'University with one or more of these email domains already exists',
        conflicts: conflictingUniversity.conflicting_domains,
      });
    }

    // Check if slug is already taken
    const existingSlug = await req.db.query(
      'SELECT url_slug FROM University WHERE url_slug = $1',
      [finalSlug]
    );

    if (existingSlug.rows.length > 0) {
      return res.status(409).json({
        error: 'URL slug already in use',
        conflicts: ['url_slug'],
        message: 'This URL slug is already taken. Please choose a different one.'
      });
    }

    const primaryDomain = emailDomains[0] || placeholderDomain;

    // Insert new university
    const result = await req.db.query(
      `INSERT INTO University (uni_name, email_domain, email_domains, logo_url, society_name, url_slug, open_enrollment, president_discord_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [uni_name, primaryDomain, emailDomains, logo_url || null, society_name || null, finalSlug, isOpenEnrollment, president_discord_id || null]
    );

    const newUniversity = result.rows[0];

    // Always create a President committee role for the new university
    const presidentRoleResult = await req.db.query(
      `INSERT INTO CommitteeRole (role_name, role_description, role_order, uni_id, is_president)
       VALUES ('President', 'Society President', 1, $1, TRUE)
       RETURNING role_id`,
      [newUniversity.uni_id]
    );
    const presidentRoleId = presidentRoleResult.rows[0].role_id;

    // If a president_discord_id was provided, eagerly assign the role if the user already exists.
    // Search by discord_id alone — the user's uni_id won't match a brand-new university yet.
    if (president_discord_id) {
      const presidentUser = await req.db.query(
        `SELECT user_id, uni_id FROM "User" WHERE discord_id = $1 LIMIT 1`,
        [president_discord_id]
      );
      if (presidentUser.rows.length > 0) {
        const { user_id, uni_id: currentUniId } = presidentUser.rows[0];
        // If the user has no university association yet, set it now
        if (!currentUniId) {
          await req.db.query(
            `UPDATE "User" SET uni_id = $1 WHERE user_id = $2`,
            [newUniversity.uni_id, user_id]
          );
          logger.info('admin.president.uni_set_on_create', ctx(req, { event: 'admin.president.uni_set_on_create', userId: user_id, uniId: newUniversity.uni_id }));
        }
        await req.db.query(
          `INSERT INTO UserCommitteeRole (user_id, role_id, assigned_at, is_active)
           VALUES ($1, $2, CURRENT_TIMESTAMP, TRUE)
           ON CONFLICT DO NOTHING`,
          [user_id, presidentRoleId]
        );
        await req.db.query(
          `INSERT INTO notification (user_id, uni_id, notification_type, title, body, link_url)
           VALUES ($1, $2, 'committee_added', 'Welcome, President!', $3, '/committee')`,
          [user_id, newUniversity.uni_id, `You've been assigned as President of ${newUniversity.uni_name}. Click to access your committee portal.`]
        );
        logger.info('admin.president.assigned_on_create', ctx(req, { event: 'admin.president.assigned_on_create', userId: user_id, uniId: newUniversity.uni_id }));
      }
    }

    // Create audit log
    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'add_university',
      targetUniId: newUniversity.uni_id,
      actionDetails: { uni_name, email_domain: primaryDomain, email_domains: emailDomains, society_name, url_slug: finalSlug },
      ipAddress: getClientIp(req)
    });

    // Create a university role in the support Discord server (fire-and-forget)
    (async () => {
      try {
        const botClient = req.app.locals.discordBot?.client;
        if (!botClient) return;

        const cfgRes = await req.db.query(
          `SELECT value FROM platform_config WHERE key = 'support_server_id' LIMIT 1`
        );
        const supportServerId = cfgRes.rows[0]?.value;
        if (!supportServerId) return;

        const guild = botClient.guilds.cache.get(supportServerId)
          || await botClient.guilds.fetch(supportServerId).catch(() => null);
        if (!guild) return;

        const roleName = society_name || uni_name;
        const role = await guild.roles.create({
          name: roleName,
          mentionable: true,
          reason: `Auto-created for new university: ${uni_name}`,
        });

        await req.db.query(
          `UPDATE University SET support_server_role_id = $1 WHERE uni_id = $2`,
          [role.id, newUniversity.uni_id]
        );
        logger.info('admin.university.support_role_created', {
          event: 'admin.university.support_role_created',
          uniId: newUniversity.uni_id,
          roleId: role.id,
          roleName: role.name,
        });
      } catch (err) {
        logger.warn('admin.university.support_role_create_failed', {
          event: 'admin.university.support_role_create_failed',
          uniId: newUniversity.uni_id,
          error: err.message,
        });
      }
    })();

    // If a president was pre-assigned, sync their support server roles now so they
    // immediately receive their university role and president role without needing
    // to rejoin the server or wait for the next backfill.
    if (president_discord_id) {
      req.app.locals.discordBot?.getFeature?.('supportServerSync')
        ?.syncUserInSupportServer(president_discord_id);
    }

    res.status(201).json({ university: newUniversity });
  } catch (error) {
    logger.error('admin.university.create_failed', ctx(req, { event: 'admin.university.create_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to add university' });
  }
});

/**
 * PUT /api/admin/universities/:uni_id
 * Update university details
 */
router.put('/universities/:uni_id', validate(UniIdParams, 'params'), validate(UniversityUpdateBody), async (req, res) => {
  const { uni_id } = req.params;
  const { uni_name, logo_url, society_name, url_slug, open_enrollment, president_discord_id } = req.body;

  try {
    // Validate url_slug format if provided
    if (url_slug !== undefined) {
      const slug_regex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
      if (!slug_regex.test(url_slug) || url_slug.length < 3 || url_slug.length > 100) {
        return res.status(400).json({
          error: 'Invalid url_slug format',
          message: 'URL slug must be 3-100 characters, lowercase alphanumeric with hyphens, and cannot start/end with hyphen'
        });
      }

      // Check if slug is already taken by another university
      const slugCheck = await req.db.query(
        'SELECT uni_id FROM University WHERE url_slug = $1 AND uni_id != $2',
        [url_slug, uni_id]
      );

      if (slugCheck.rows.length > 0) {
        return res.status(409).json({
          error: 'URL slug already in use',
          message: 'This URL slug is already taken by another university'
        });
      }
    }

    // Check if university exists
    const existing = await req.db.query(
      'SELECT * FROM University WHERE uni_id = $1',
      [uni_id]
    );

    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'University not found' });
    }

    const existingUniversity = existing.rows[0];
    const emailDomains = resolveUniversityDomains(req.body, {
      isUpdate: true,
      fallbackDomain: existingUniversity.email_domain,
    });
    const effectiveOpenEnrollment = open_enrollment !== undefined
      ? (open_enrollment === true || open_enrollment === 'true')
      : existingUniversity.open_enrollment;

    if (emailDomains !== null) {
      if (emailDomains.length === 0 && !effectiveOpenEnrollment) {
        return res.status(400).json({ error: 'At least one email domain is required' });
      }

      if (!effectiveOpenEnrollment) {
        const invalidDomain = emailDomains.find((domain) => !isAcademicEmailDomain(domain));
        if (invalidDomain) {
          return res.status(400).json({
            error: 'Invalid email domain format',
            message: `Domain "${invalidDomain}" is not a recognised academic domain`,
          });
        }
      }

      const conflictingUniversity = await findConflictingUniversityDomains(req.db, emailDomains, Number(uni_id));
      if (conflictingUniversity) {
        return res.status(409).json({
          error: 'University with one or more of these email domains already exists',
          conflicts: conflictingUniversity.conflicting_domains,
        });
      }
    }

    if (emailDomains === null && !effectiveOpenEnrollment) {
      const invalidExistingDomain = (existingUniversity.email_domains || []).find((domain) => !isAcademicEmailDomain(domain));
      if (invalidExistingDomain) {
        return res.status(400).json({
          error: 'Email domains required',
          message: 'Provide at least one academic email domain before disabling open enrollment.',
        });
      }
    }

    // Build update query dynamically based on provided fields
    const updates = [];
    const values = [];
    let paramCount = 1;

    if (uni_name !== undefined) {
      updates.push(`uni_name = $${paramCount++}`);
      values.push(uni_name);
    }
    if (emailDomains !== null) {
      updates.push(`email_domain = $${paramCount++}`);
      values.push(emailDomains[0] || existingUniversity.email_domain);
      updates.push(`email_domains = $${paramCount++}`);
      values.push(emailDomains);
    }
    if (logo_url !== undefined) {
      updates.push(`logo_url = $${paramCount++}`);
      values.push(logo_url);
    }
    if (society_name !== undefined) {
      updates.push(`society_name = $${paramCount++}`);
      values.push(society_name);
    }
    if (url_slug !== undefined) {
      updates.push(`url_slug = $${paramCount++}`);
      values.push(url_slug);
    }
    if (open_enrollment !== undefined) {
      updates.push(`open_enrollment = $${paramCount++}`);
      values.push(open_enrollment === true || open_enrollment === 'true');
    }
    if (president_discord_id !== undefined) {
      updates.push(`president_discord_id = $${paramCount++}`);
      values.push(president_discord_id || null);
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No fields to update' });
    }

    values.push(uni_id);
    const result = await req.db.query(
      `UPDATE University SET ${updates.join(', ')} WHERE uni_id = $${paramCount} RETURNING *`,
      values
    );

    // If president_discord_id was updated, eagerly assign the role if the user already exists
    if (president_discord_id) {
      const presidentRoleResult = await req.db.query(
        `SELECT role_id FROM CommitteeRole WHERE uni_id = $1 AND is_president = TRUE LIMIT 1`,
        [uni_id]
      );
      if (presidentRoleResult.rows.length > 0) {
        const presidentRoleId = presidentRoleResult.rows[0].role_id;
        // Search by discord_id alone — the user's uni_id may not match this university yet
        const presidentUser = await req.db.query(
          `SELECT user_id, uni_id as current_uni_id FROM "User" WHERE discord_id = $1 LIMIT 1`,
          [president_discord_id]
        );
        if (presidentUser.rows.length > 0) {
          const { user_id, current_uni_id } = presidentUser.rows[0];
          if (!current_uni_id) {
            await req.db.query(
              `UPDATE "User" SET uni_id = $1 WHERE user_id = $2`,
              [uni_id, user_id]
            );
            logger.info('admin.president.uni_set_on_update', ctx(req, { event: 'admin.president.uni_set_on_update', userId: user_id, uniId: uni_id }));
          }
          const alreadyAssigned = await req.db.query(
            `SELECT 1 FROM UserCommitteeRole ucr
             JOIN CommitteeRole cr ON cr.role_id = ucr.role_id
             WHERE cr.uni_id = $1 AND cr.is_president = TRUE AND ucr.is_active = TRUE`,
            [uni_id]
          );
          if (alreadyAssigned.rows.length === 0) {
            await req.db.query(
              `INSERT INTO UserCommitteeRole (user_id, role_id, assigned_at, is_active)
               VALUES ($1, $2, CURRENT_TIMESTAMP, TRUE)
               ON CONFLICT DO NOTHING`,
              [user_id, presidentRoleId]
            );
            await req.db.query(
              `INSERT INTO notification (user_id, uni_id, notification_type, title, body, link_url)
               VALUES ($1, $2, 'committee_added', 'Welcome, President!', $3, '/committee')`,
              [user_id, uni_id, `You've been assigned as President of ${result.rows[0].uni_name}. Click to access your committee portal.`]
            );
            logger.info('admin.president.assigned_on_update', ctx(req, { event: 'admin.president.assigned_on_update', userId: user_id, uniId: uni_id }));
          }
        }
      }
    }

    // Create audit log
    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'update_university',
      targetUniId: parseInt(uni_id),
      actionDetails: { changes: req.body },
      ipAddress: getClientIp(req)
    });

    res.json({ university: result.rows[0] });
  } catch (error) {
    logger.error('admin.university.update_failed', ctx(req, { event: 'admin.university.update_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to update university' });
  }
});

/**
 * DELETE /api/admin/universities/:uni_id
 * Delete university (cascade deletes users, teams, roles)
 */
router.delete('/universities/:uni_id', validate(UniIdParams, 'params'), async (req, res) => {
  const { uni_id } = req.params;

  try {
    // Get university info for audit log
    const university = await req.db.query(
      'SELECT uni_name FROM University WHERE uni_id = $1',
      [uni_id]
    );

    if (university.rows.length === 0) {
      return res.status(404).json({ error: 'University not found' });
    }

    // Delete university (cascade will handle related records)
    await req.db.query('DELETE FROM University WHERE uni_id = $1', [uni_id]);

    // Create audit log
    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'delete_university',
      targetUniId: parseInt(uni_id),
      actionDetails: { uni_name: university.rows[0].uni_name },
      ipAddress: getClientIp(req)
    });

    res.json({ message: 'University deleted successfully' });
  } catch (error) {
    logger.error('admin.university.delete_failed', ctx(req, { event: 'admin.university.delete_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to delete university' });
  }
});

// ============================================================================
// USER MANAGEMENT
// ============================================================================

/**
 * GET /api/admin/users
 * Search and list users with filters
 * Query params: search, uni_id, verified, is_admin, page, limit
 */
router.get('/users', async (req, res) => {
  const {
    search = '',
    uni_id,
    verified,
    is_admin,
    page = 1,
    limit = 50
  } = req.query;

  try {
    const conditions = [];
    const values = [];
    let paramCount = 1;

    // Search by username, display_name, or email
    if (search) {
      conditions.push(`(
        username ILIKE $${paramCount} OR
        display_name ILIKE $${paramCount} OR
        university_email ILIKE $${paramCount}
      )`);
      values.push(`%${search}%`);
      paramCount++;
    }

    // Filter by university
    if (uni_id) {
      conditions.push(`uni_id = $${paramCount}`);
      values.push(uni_id);
      paramCount++;
    }

    // Filter by verified status
    if (verified !== undefined) {
      conditions.push(`verified = $${paramCount}`);
      values.push(verified === 'true');
      paramCount++;
    }

    // Filter by admin status
    if (is_admin !== undefined) {
      conditions.push(`is_platform_admin = $${paramCount}`);
      values.push(is_admin === 'true');
      paramCount++;
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // Get total count
    const countResult = await req.db.query(
      `SELECT COUNT(*) FROM "User" ${whereClause}`,
      values
    );
    const total = parseInt(countResult.rows[0].count);

    // Get paginated results
    const offset = (page - 1) * limit;
    values.push(limit, offset);

    const result = await req.db.query(
      `SELECT
        user_id,
        username,
        display_name,
        discord_id,
        avatar_url,
        university_email,
        personal_email,
        uni_id,
        verified,
        is_alumni,
        is_platform_admin,
        created_at,
        (SELECT uni_name FROM University WHERE University.uni_id = "User".uni_id) as university_name,
        (SELECT COUNT(DISTINCT team_id) FROM TeamUser WHERE TeamUser.user_id = "User".user_id AND TeamUser.is_active = TRUE) as team_count,
        (SELECT COUNT(DISTINCT role_id) FROM UserCommitteeRole WHERE UserCommitteeRole.user_id = "User".user_id AND UserCommitteeRole.is_active = TRUE) as committee_count
      FROM "User"
      ${whereClause}
      ORDER BY created_at DESC
      LIMIT $${paramCount} OFFSET $${paramCount + 1}`,
      values
    );

    res.json({
      users: result.rows,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    logger.error('admin.users.fetch_failed', ctx(req, { event: 'admin.users.fetch_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

/**
 * GET /api/admin/users/:user_id
 * Get detailed user information including roles and teams
 */
router.get('/users/:user_id', validate(UserIdParams, 'params'), async (req, res) => {
  const { user_id } = req.params;

  try {
    // Get user info
    const userResult = await req.db.query(
      `SELECT
        user_id,
        username,
        display_name,
        discord_id,
        avatar_url,
        university_email,
        personal_email,
        uni_id,
        secondary_uni_id,
        active_uni_id,
        verified,
        is_alumni,
        is_platform_admin,
        is_premium,
        created_at,
        (SELECT uni_name FROM University WHERE University.uni_id = "User".uni_id) as university_name,
        (SELECT uni_name FROM University WHERE University.uni_id = "User".secondary_uni_id) as secondary_university_name
      FROM "User"
      WHERE user_id = $1`,
      [user_id]
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Get current roles
    const rolesResult = await req.db.query(
      `SELECT
        ucr.role_id,
        cr.role_name as committee_role,
        u.uni_name as committee_name,
        ucr.assigned_at as start_date
      FROM UserCommitteeRole ucr
      JOIN CommitteeRole cr ON ucr.role_id = cr.role_id
      JOIN University u ON cr.uni_id = u.uni_id
      WHERE ucr.user_id = $1 AND ucr.is_active = TRUE
      ORDER BY cr.role_order`,
      [user_id]
    );

    // Get team memberships (if Team table exists - simplified query)
    const teamsResult = await req.db.query(
      `SELECT
        t.team_id,
        t.team_name,
        g.game_name
      FROM Team t
      LEFT JOIN Game g ON t.game_id = g.game_id
      WHERE t.is_active = TRUE AND t.team_id IN (
        SELECT DISTINCT team_id FROM TeamUser WHERE user_id = $1 AND is_active = TRUE
      )`,
      [user_id]
    ).catch(() => ({ rows: [] })); // Gracefully handle if TeamUser doesn't exist

    // Combine user data with teams and committees
    const userWithDetails = {
      ...userResult.rows[0],
      teams: teamsResult.rows,
      committees: rolesResult.rows
    };

    res.json({
      user: userWithDetails
    });
  } catch (error) {
    logger.error('admin.user.detail_failed', ctx(req, { event: 'admin.user.detail_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to fetch user details' });
  }
});

/**
 * POST /api/admin/users/:user_id/promote-admin
 * Promote user to platform admin
 */
router.post('/users/:user_id/promote-admin', validate(UserIdParams, 'params'), async (req, res) => {
  const { user_id } = req.params;

  try {
    const result = await req.db.query(
      `UPDATE "User"
       SET is_platform_admin = TRUE
       WHERE user_id = $1 AND is_platform_admin = FALSE
       RETURNING user_id, username, display_name, is_platform_admin`,
      [user_id]
    );

    if (result.rows.length === 0) {
      return res.status(400).json({ error: 'User not found or already admin' });
    }

    // Create audit log
    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'promote_admin',
      targetUserId: parseInt(user_id),
      actionDetails: { username: result.rows[0].username },
      ipAddress: getClientIp(req)
    });

    // Re-sync support server roles to assign admin role
    req.app.locals.discordBot?.getFeature?.('supportServerSync')
      ?.syncUserByPlatformId(parseInt(user_id));

    res.json({ user: result.rows[0] });
  } catch (error) {
    logger.error('admin.user.promote_failed', ctx(req, { event: 'admin.user.promote_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to promote admin' });
  }
});

/**
 * POST /api/admin/users/:user_id/demote-admin
 * Remove platform admin status
 */
router.post('/users/:user_id/demote-admin', validate(UserIdParams, 'params'), async (req, res) => {
  const { user_id } = req.params;

  try {
    // Prevent self-demotion
    if (parseInt(user_id) === req.adminUser.userId) {
      return res.status(400).json({ error: 'Cannot demote yourself' });
    }

    const result = await req.db.query(
      `UPDATE "User"
       SET is_platform_admin = FALSE
       WHERE user_id = $1 AND is_platform_admin = TRUE
       RETURNING user_id, username, display_name, is_platform_admin`,
      [user_id]
    );

    if (result.rows.length === 0) {
      return res.status(400).json({ error: 'User not found or not admin' });
    }

    // Create audit log
    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'demote_admin',
      targetUserId: parseInt(user_id),
      actionDetails: { username: result.rows[0].username },
      ipAddress: getClientIp(req)
    });

    // Re-sync support server roles to remove admin role
    req.app.locals.discordBot?.getFeature?.('supportServerSync')
      ?.syncUserByPlatformId(parseInt(user_id));

    res.json({ user: result.rows[0] });
  } catch (error) {
    logger.error('admin.user.demote_failed', ctx(req, { event: 'admin.user.demote_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to demote admin' });
  }
});

/**
 * PATCH /api/admin/users/:user_id/toggle-alumni
 * Toggle user's alumni status
 */
router.patch('/users/:user_id/toggle-alumni', validate(UserIdParams, 'params'), validate(UserAlumniBody), async (req, res) => {
  const { user_id } = req.params;
  const { is_alumni } = req.body;

  try {
    const result = await req.db.query(
      `UPDATE "User"
       SET is_alumni = $2
       WHERE user_id = $1
       RETURNING user_id, username, display_name, is_alumni`,
      [user_id, is_alumni]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Create audit log
    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: is_alumni ? 'mark_as_alumni' : 'mark_as_student',
      targetUserId: parseInt(user_id),
      actionDetails: { username: result.rows[0].username, is_alumni },
      ipAddress: getClientIp(req)
    });

    res.json({ user: result.rows[0] });
  } catch (error) {
    logger.error('admin.user.alumni_toggle_failed', ctx(req, { event: 'admin.user.alumni_toggle_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to update alumni status' });
  }
});

/**
 * PATCH /api/admin/users/:user_id/verify-student
 * Manually set a user's student email and mark them as verified.
 * The DB trigger will reject the email if it doesn't match the university domain.
 */
router.patch('/users/:user_id/verify-student', validate(UserIdParams, 'params'), validate(SetStudentEmailBody), async (req, res) => {
  const { user_id } = req.params;
  const { university_email, uni_id } = req.body;

  try {
    // Verify university exists
    const uniCheck = await req.db.query(
      'SELECT uni_name FROM University WHERE uni_id = $1',
      [uni_id]
    );
    if (uniCheck.rows.length === 0) {
      return res.status(404).json({ error: 'University not found' });
    }

    const result = await req.db.query(
      `UPDATE "User"
       SET university_email = $2, uni_id = $3, verified = TRUE, is_alumni = FALSE, needs_reverification = FALSE
       WHERE user_id = $1
       RETURNING user_id, username, display_name, university_email, uni_id, verified, is_alumni`,
      [user_id, university_email, uni_id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'manually_verify_student',
      targetUserId: parseInt(user_id),
      actionDetails: { username: result.rows[0].username, university_email },
      ipAddress: getClientIp(req)
    });

    logger.info('admin.user.student_verified', ctx(req, { event: 'admin.user.student_verified', userId: user_id, university_email }));
    res.json({ user: result.rows[0] });
  } catch (error) {
    if (error.message?.includes('Email domain does not match')) {
      return res.status(400).json({ error: error.message });
    }
    logger.error('admin.user.verify_student_failed', ctx(req, { event: 'admin.user.verify_student_failed', userId: user_id, error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to verify student' });
  }
});

/**
 * PATCH /api/admin/users/:user_id/university-email
 * Change a user's university email without verifying them.
 * Sets verified=FALSE so the user must re-verify their email.
 */
router.patch('/users/:user_id/university-email', validate(UserIdParams, 'params'), validate(ChangeEmailBody), async (req, res) => {
  const { user_id } = req.params;
  const { university_email } = req.body;

  try {
    const result = await req.db.query(
      `UPDATE "User"
       SET university_email = $2, verified = FALSE, needs_reverification = FALSE
       WHERE user_id = $1
       RETURNING user_id, username, university_email, verified`,
      [user_id, university_email]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'change_university_email',
      targetUserId: parseInt(user_id),
      actionDetails: { username: result.rows[0].username, university_email },
      ipAddress: getClientIp(req)
    });

    logger.info('admin.user.email_changed', ctx(req, { event: 'admin.user.email_changed', userId: user_id, university_email }));
    res.json({ user: result.rows[0] });
  } catch (error) {
    if (error.message?.includes('domain')) {
      return res.status(400).json({ error: error.message });
    }
    logger.error('admin.user.email_change_failed', ctx(req, { event: 'admin.user.email_change_failed', userId: user_id, error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to change university email' });
  }
});

/**
 * DELETE /api/admin/users/:user_id
 * Delete (unregister) a user from the platform
 */
router.delete('/users/:user_id', validate(UserIdParams, 'params'), async (req, res) => {
  const { user_id } = req.params;

  // Prevent self-deletion
  if (parseInt(user_id) === req.adminUser.userId) {
    return res.status(400).json({ error: 'You cannot delete your own account' });
  }

  try {
    const userResult = await req.db.query(
      'SELECT user_id, username, display_name, is_platform_admin FROM "User" WHERE user_id = $1',
      [user_id]
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const targetUser = userResult.rows[0];

    // Prevent deleting other admins without elevated context
    if (targetUser.is_platform_admin) {
      return res.status(400).json({ error: 'Cannot delete a platform admin. Demote them first.' });
    }

    // Check for trial templates created by this user - they use ON DELETE RESTRICT
    // and must be deleted or transferred before the user can be removed.
    const templateCheck = await req.db.query(
      'SELECT COUNT(*) AS count FROM TrialTemplate WHERE created_by = $1',
      [user_id]
    );
    if (parseInt(templateCheck.rows[0].count) > 0) {
      return res.status(400).json({
        error: `User has ${templateCheck.rows[0].count} trial template(s). Delete or transfer them before removing this account.`
      });
    }

    // Audit log must be written before the DELETE so the FK reference is still valid.
    // ON DELETE SET NULL will nullify target_user_id once the user row is removed.
    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'delete_user',
      targetUserId: parseInt(user_id),
      actionDetails: { username: targetUser.username, display_name: targetUser.display_name },
      ipAddress: getClientIp(req)
    });

    await req.db.query('DELETE FROM "User" WHERE user_id = $1', [user_id]);

    res.json({ success: true });
  } catch (error) {
    logger.error('admin.user.delete_failed', ctx(req, { event: 'admin.user.delete_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to delete user' });
  }
});

/**
 * PATCH /api/admin/users/:user_id/university
 * Switch a user's university. Marks them inactive on active teams from the old university.
 * Pass uni_id: null to remove from all universities.
 */
router.patch('/users/:user_id/university', validate(UserIdParams, 'params'), validate(UserUniversityBody), async (req, res) => {
  const { user_id } = req.params;
  const { uni_id } = req.body; // null to clear, or a uni_id number

  try {
    const userResult = await req.db.query(
      'SELECT user_id, username, display_name, uni_id FROM "User" WHERE user_id = $1',
      [user_id]
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const oldUniId = userResult.rows[0].uni_id;

    // If switching to the same university, no-op
    if ((uni_id || null) === (oldUniId || null)) {
      return res.status(400).json({ error: 'User is already in this university' });
    }

    // If user had a previous university, mark them inactive on those teams
    if (oldUniId) {
      await req.db.query(
        `UPDATE TeamUser tu
         SET is_active = FALSE, left_at = NOW()
         FROM Team t
         WHERE tu.team_id = t.team_id
           AND tu.user_id = $1
           AND tu.is_active = TRUE
           AND t.uni_id = $2`,
        [user_id, oldUniId]
      );
    }

    // Update user's university - clear email/verified so they need to re-verify
    await req.db.query(
      `UPDATE "User"
       SET uni_id = $2,
           university_email = NULL,
           verified = FALSE
       WHERE user_id = $1`,
      [user_id, uni_id || null]
    );

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'switch_university',
      targetUserId: parseInt(user_id),
      actionDetails: {
        username: userResult.rows[0].username,
        old_uni_id: oldUniId,
        new_uni_id: uni_id || null
      },
      ipAddress: getClientIp(req)
    });

    // Re-sync support server roles: removes old university role, assigns new one
    req.app.locals.discordBot?.getFeature?.('supportServerSync')
      ?.syncUserByPlatformId(parseInt(user_id));

    res.json({ success: true });
  } catch (error) {
    logger.error('admin.user.uni_switch_failed', ctx(req, { event: 'admin.user.uni_switch_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to switch university' });
  }
});

/**
 * POST /api/admin/users/:user_id/assign-manager
 * Assign user as university manager
 */
router.post('/users/:user_id/assign-manager', validate(UserIdParams, 'params'), validate(AssignManagerBody), async (req, res) => {
  const { user_id } = req.params;
  const { uni_id } = req.body;

  try {
    // Check if already assigned
    const existing = await req.db.query(
      'SELECT * FROM UniversityManager WHERE manager_id = $1 AND uni_id = $2 AND is_active = TRUE',
      [user_id, uni_id]
    );

    if (existing.rows.length > 0) {
      return res.status(400).json({ error: 'User is already a manager for this university' });
    }

    // Insert manager assignment
    const result = await req.db.query(
      `INSERT INTO UniversityManager (manager_id, uni_id, assigned_by)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [user_id, uni_id, req.adminUser.userId]
    );

    // Create audit log
    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'assign_university_manager',
      targetUserId: parseInt(user_id),
      targetUniId: parseInt(uni_id),
      ipAddress: getClientIp(req)
    });

    res.status(201).json({ manager: result.rows[0] });
  } catch (error) {
    logger.error('admin.manager.assign_failed', ctx(req, { event: 'admin.manager.assign_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to assign manager' });
  }
});

/**
 * DELETE /api/admin/users/:user_id/university-manager/:uni_id
 * Remove university manager assignment
 */
router.delete('/users/:user_id/university-manager/:uni_id', validate(UserIdParams.merge(UniIdParams), 'params'), async (req, res) => {
  const { user_id, uni_id } = req.params;

  try {
    const result = await req.db.query(
      `UPDATE UniversityManager
       SET is_active = FALSE
       WHERE manager_id = $1 AND uni_id = $2 AND is_active = TRUE
       RETURNING *`,
      [user_id, uni_id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Manager assignment not found' });
    }

    // Create audit log
    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'remove_university_manager',
      targetUserId: parseInt(user_id),
      targetUniId: parseInt(uni_id),
      ipAddress: getClientIp(req)
    });

    res.json({ message: 'Manager assignment removed' });
  } catch (error) {
    logger.error('admin.manager.remove_failed', ctx(req, { event: 'admin.manager.remove_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to remove manager' });
  }
});

// ============================================================================
// PREMIUM MANAGEMENT
// ============================================================================

/**
 * PUT /api/admin/users/:user_id/premium
 * Grant or revoke premium for a user
 * body: { grant: boolean }
 */
router.put('/users/:user_id/premium', validate(UserIdParams, 'params'), validate(GrantBody), async (req, res) => {
  const { user_id } = req.params;
  const { grant } = req.body;

  try {
    const userResult = await req.db.query(
      'SELECT user_id, username, display_name, is_premium FROM "User" WHERE user_id = $1',
      [user_id]
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    await req.db.query(
      `UPDATE "User"
       SET is_premium = $1,
           premium_since = CASE WHEN $1 = TRUE AND is_premium = FALSE THEN NOW() ELSE premium_since END
       WHERE user_id = $2`,
      [grant, user_id]
    );

    const actionType = grant ? 'grant_user_premium' : 'revoke_user_premium';
    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType,
      targetUserId: parseInt(user_id),
      ipAddress: getClientIp(req),
    });

    res.json({ success: true, is_premium: grant });
  } catch (error) {
    logger.error('admin.user.premium_toggle_failed', ctx(req, { event: 'admin.user.premium_toggle_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to update user premium status' });
  }
});

/**
 * PUT /api/admin/users/:user_id/secondary-university
 * Set or clear a user's secondary university enrollment (dual enrollment).
 * body: { secondary_uni_id: number | null }
 */
router.put('/users/:user_id/secondary-university', validate(UserIdParams, 'params'), validate(SecondaryUniBody), async (req, res) => {
  const { user_id } = req.params;
  const { secondary_uni_id } = req.body;

  try {
    const userRes = await req.db.query(
      'SELECT user_id, username, uni_id FROM "User" WHERE user_id = $1',
      [user_id]
    );
    if (!userRes.rows.length) return res.status(404).json({ error: 'User not found' });

    const user = userRes.rows[0];
    const newSecondaryId = secondary_uni_id || null;

    if (newSecondaryId !== null) {
      if (newSecondaryId === user.uni_id) {
        return res.status(400).json({ error: 'Secondary university cannot be the same as the primary university' });
      }
      const uniRes = await req.db.query(
        'SELECT uni_id FROM University WHERE uni_id = $1',
        [newSecondaryId]
      );
      if (!uniRes.rows.length) return res.status(404).json({ error: 'University not found' });
    }

    await req.db.query(
      `UPDATE "User" SET secondary_uni_id = $1, active_uni_id = NULL WHERE user_id = $2`,
      [newSecondaryId, user_id]
    );

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'set_secondary_university',
      targetUserId: parseInt(user_id),
      actionDetails: { username: user.username, secondary_uni_id: newSecondaryId },
      ipAddress: getClientIp(req),
    });

    res.json({ success: true, secondary_uni_id: newSecondaryId });
  } catch (error) {
    logger.error('admin.user.secondary_uni_failed', ctx(req, { event: 'admin.user.secondary_uni_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to update secondary university' });
  }
});

/**
 * PUT /api/admin/universities/:uni_id/premium
 * Grant or revoke premium for a university
 * body: { grant: boolean }
 */
router.put('/universities/:uni_id/premium', validate(UniIdParams, 'params'), validate(GrantBody), async (req, res) => {
  const { uni_id } = req.params;
  const { grant } = req.body;

  try {
    const uniResult = await req.db.query(
      'SELECT uni_id, uni_name, is_premium FROM University WHERE uni_id = $1',
      [uni_id]
    );

    if (uniResult.rows.length === 0) {
      return res.status(404).json({ error: 'University not found' });
    }

    await req.db.query(
      `UPDATE University
       SET is_premium = $1,
           premium_since = CASE WHEN $1 = TRUE AND is_premium = FALSE THEN NOW() ELSE premium_since END
       WHERE uni_id = $2`,
      [grant, uni_id]
    );

    const actionType = grant ? 'grant_uni_premium' : 'revoke_uni_premium';
    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType,
      targetUniId: parseInt(uni_id),
      ipAddress: getClientIp(req),
    });

    res.json({ success: true, is_premium: grant });
  } catch (error) {
    logger.error('admin.university.premium_toggle_failed', ctx(req, { event: 'admin.university.premium_toggle_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to update university premium status' });
  }
});

/**
 * PUT /api/admin/universities/:uni_id/hide
 * Toggle university visibility in scrim searches and the universities listing
 * body: { hide: boolean }
 */
router.put('/universities/:uni_id/hide', validate(UniIdParams, 'params'), validate(z.object({ hide: z.boolean() })), async (req, res) => {
  const { uni_id } = req.params;
  const { hide } = req.body;

  try {
    const uniResult = await req.db.query(
      'SELECT uni_id, uni_name FROM University WHERE uni_id = $1',
      [uni_id]
    );

    if (uniResult.rows.length === 0) {
      return res.status(404).json({ error: 'University not found' });
    }

    await req.db.query(
      'UPDATE University SET is_hidden = $1 WHERE uni_id = $2',
      [hide, uni_id]
    );

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: hide ? 'hide_university' : 'unhide_university',
      targetUniId: parseInt(uni_id),
      ipAddress: getClientIp(req),
    });

    res.json({ success: true, is_hidden: hide });
  } catch (error) {
    logger.error('admin.university.hide_toggle_failed', ctx(req, { event: 'admin.university.hide_toggle_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to update university visibility' });
  }
});

/**
 * PUT /api/admin/universities/:uni_id/disable
 * Toggle university disabled state - blocks committee portal, member dashboard, and public page
 * body: { disable: boolean }
 */
router.put('/universities/:uni_id/disable', validate(UniIdParams, 'params'), validate(z.object({ disable: z.boolean() })), async (req, res) => {
  const { uni_id } = req.params;
  const { disable } = req.body;

  try {
    const uniResult = await req.db.query(
      'SELECT uni_id, uni_name FROM University WHERE uni_id = $1',
      [uni_id]
    );

    if (uniResult.rows.length === 0) {
      return res.status(404).json({ error: 'University not found' });
    }

    await req.db.query(
      'UPDATE University SET is_disabled = $1 WHERE uni_id = $2',
      [disable, uni_id]
    );

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: disable ? 'disable_university' : 'enable_university',
      targetUniId: parseInt(uni_id),
      ipAddress: getClientIp(req),
    });

    res.json({ success: true, is_disabled: disable });
  } catch (error) {
    logger.error('admin.university.disable_toggle_failed', ctx(req, { event: 'admin.university.disable_toggle_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to update university disabled state' });
  }
});

// ============================================================================
// COMMITTEE MANAGEMENT
// ============================================================================

/**
 * GET /api/admin/universities/:uni_id/committee
 * View active committee structure for a university
 */
router.get('/universities/:uni_id/committee', validate(UniIdParams, 'params'), async (req, res) => {
  const { uni_id } = req.params;

  try {
    const result = await req.db.query(
      `SELECT
        ucr.user_id,
        ucr.role_id,
        u.username,
        u.display_name,
        u.avatar_url,
        cr.role_name as committee_role,
        uni.uni_name as committee_name,
        cr.role_order,
        cr.role_description,
        ucr.assigned_at as start_date,
        EXTRACT(DAY FROM (CURRENT_TIMESTAMP - ucr.assigned_at))::INTEGER as days_in_role,
        ucr.is_active
      FROM UserCommitteeRole ucr
      JOIN "User" u ON ucr.user_id = u.user_id
      JOIN CommitteeRole cr ON ucr.role_id = cr.role_id
      JOIN University uni ON cr.uni_id = uni.uni_id
      WHERE cr.uni_id = $1 AND ucr.is_active = TRUE
      ORDER BY cr.role_order, ucr.assigned_at`,
      [uni_id]
    );

    res.json({ committee: result.rows });
  } catch (error) {
    logger.error('admin.committee.fetch_failed', ctx(req, { event: 'admin.committee.fetch_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to fetch committee' });
  }
});

/**
 * POST /api/admin/committee-roles/end
 * Manually end a committee role assignment (for term endings)
 * Body: { user_id, role_id }
 */
router.post('/committee-roles/end', validate(CommitteeEndBody), async (req, res) => {
  const { user_id, role_id } = req.body;

  try {
    // Find the active assignment
    const activeRole = await req.db.query(
      `SELECT ucr.*, cr.role_name, u.username
       FROM UserCommitteeRole ucr
       JOIN CommitteeRole cr ON ucr.role_id = cr.role_id
       JOIN "User" u ON ucr.user_id = u.user_id
       WHERE ucr.user_id = $1 AND ucr.role_id = $2 AND ucr.is_active = TRUE`,
      [user_id, role_id]
    );

    if (activeRole.rows.length === 0) {
      return res.status(404).json({ error: 'Active role assignment not found' });
    }

    // End the role
    await req.db.query(
      `UPDATE UserCommitteeRole
       SET is_active = FALSE, ended_at = CURRENT_TIMESTAMP
       WHERE user_id = $1 AND role_id = $2 AND is_active = TRUE`,
      [user_id, role_id]
    );

    // Create audit log
    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'end_committee_role',
      targetUserId: parseInt(user_id),
      actionDetails: {
        role_name: activeRole.rows[0].role_name,
        username: activeRole.rows[0].username,
        assigned_at: activeRole.rows[0].assigned_at
      },
      ipAddress: getClientIp(req)
    });

    res.json({ message: 'Role assignment ended successfully' });
  } catch (error) {
    logger.error('admin.committee.role_end_failed', ctx(req, { event: 'admin.committee.role_end_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to end role assignment' });
  }
});

/**
 * GET /api/admin/committee-roles/history
 * View role assignment history
 * Query params: user_id, role_id, uni_id
 */
router.get('/committee-roles/history', async (req, res) => {
  const { user_id, role_id, uni_id } = req.query;

  try {
    const conditions = [];
    const values = [];
    let paramCount = 1;

    if (user_id) {
      conditions.push(`ucr.user_id = $${paramCount++}`);
      values.push(user_id);
    }
    if (role_id) {
      conditions.push(`ucr.role_id = $${paramCount++}`);
      values.push(role_id);
    }
    if (uni_id) {
      conditions.push(`cr.uni_id = $${paramCount++}`);
      values.push(uni_id);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const result = await req.db.query(
      `SELECT
        ucr.user_id,
        ucr.role_id,
        u.username,
        u.display_name,
        cr.role_name AS committee_role,
        uni.uni_name AS committee_name,
        ucr.assigned_at AS start_date,
        ucr.ended_at AS end_date,
        ucr.is_active,
        EXTRACT(DAY FROM (COALESCE(ucr.ended_at, NOW()) - ucr.assigned_at))::int AS days_served
      FROM UserCommitteeRole ucr
      JOIN "User" u ON ucr.user_id = u.user_id
      JOIN CommitteeRole cr ON ucr.role_id = cr.role_id
      JOIN University uni ON cr.uni_id = uni.uni_id
      ${whereClause}
      ORDER BY ucr.assigned_at DESC
      LIMIT 100`,
      values
    );

    res.json({ history: result.rows });
  } catch (error) {
    logger.error('admin.committee.role_history_failed', ctx(req, { event: 'admin.committee.role_history_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to fetch role history' });
  }
});

/**
 * GET /api/admin/universities/:uni_id/roles
 * Get all committee roles for a university
 */
router.get('/universities/:uni_id/roles', validate(UniIdParams, 'params'), async (req, res) => {
  const { uni_id } = req.params;

  try {
    const result = await req.db.query(
      `SELECT
        cr.role_id,
        cr.role_name,
        cr.role_order,
        cr.role_description,
        cr.created_at,
        (SELECT COUNT(*) FROM UserCommitteeRole ucr
         WHERE ucr.role_id = cr.role_id AND ucr.is_active = TRUE) as active_members,
        COALESCE(
          json_agg(
            json_build_object(
              'permission_id', rp.permission_id,
              'permission_type', rp.permission_type,
              'game_id', rp.game_id,
              'game_name', g.game_name
            )
          ) FILTER (WHERE rp.permission_id IS NOT NULL),
          '[]'
        ) as permissions
      FROM CommitteeRole cr
      LEFT JOIN rolepermission rp ON rp.role_id = cr.role_id
      LEFT JOIN game g ON g.game_id = rp.game_id
      WHERE cr.uni_id = $1
      GROUP BY cr.role_id, cr.role_name, cr.role_order, cr.role_description, cr.created_at
      ORDER BY cr.role_order, cr.role_name`,
      [uni_id]
    );

    res.json({ roles: result.rows });
  } catch (error) {
    logger.error('admin.committee.roles_fetch_failed', ctx(req, { event: 'admin.committee.roles_fetch_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to fetch roles' });
  }
});

/**
 * POST /api/admin/universities/:uni_id/roles
 * Create a new committee role for a university
 * Body: { role_name, role_description, role_order, is_president }
 */
router.post('/universities/:uni_id/roles', validate(UniIdParams, 'params'), validate(CommitteeRoleBody), async (req, res) => {
  const { uni_id } = req.params;
  const { role_name, role_description, role_order, is_president } = req.body;

  try {
    // Check if role name already exists for this university
    const existing = await req.db.query(
      'SELECT role_id FROM CommitteeRole WHERE uni_id = $1 AND role_name = $2',
      [uni_id, role_name.trim()]
    );

    if (existing.rows.length > 0) {
      return res.status(400).json({ error: 'A role with this name already exists for this university' });
    }

    // Insert the new role
    const result = await req.db.query(
      `INSERT INTO CommitteeRole (role_name, role_description, role_order, uni_id, is_president)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING role_id, role_name, role_description, role_order, is_president, created_at`,
      [role_name.trim(), role_description || null, role_order || 999, uni_id, Boolean(is_president)]
    );

    // Create audit log
    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'create_committee_role',
      targetUniId: parseInt(uni_id),
      actionDetails: {
        role_id: result.rows[0].role_id,
        role_name: result.rows[0].role_name
      },
      ipAddress: getClientIp(req)
    });

    res.status(201).json({
      message: 'Role created successfully',
      role: result.rows[0]
    });
  } catch (error) {
    logger.error('admin.committee.role_create_failed', ctx(req, { event: 'admin.committee.role_create_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to create role' });
  }
});

/**
 * POST /api/admin/universities/:uni_id/roles/:role_id/permissions
 * Add a permission to a role
 * Body: { permission_type, game_id }
 */
router.post('/universities/:uni_id/roles/:role_id/permissions', validate(UniIdParams.merge(RoleIdParams), 'params'), validate(PermissionBody), async (req, res) => {
  const { uni_id, role_id } = req.params;
  const { permission_type, game_id } = req.body;

  try {
    // Verify role exists and belongs to this university
    const roleCheck = await req.db.query(
      'SELECT role_id, role_name FROM committeerole WHERE role_id = $1 AND uni_id = $2',
      [role_id, uni_id]
    );

    if (roleCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Role not found' });
    }

    // Check if permission already exists
    const existingPerm = await req.db.query(
      `SELECT permission_id FROM rolepermission
       WHERE role_id = $1 AND permission_type = $2
       AND (game_id = $3 OR (game_id IS NULL AND $3 IS NULL))`,
      [role_id, permission_type, game_id || null]
    );

    if (existingPerm.rows.length > 0) {
      return res.status(400).json({ error: 'This permission is already assigned to this role' });
    }

    // Add permission
    const result = await req.db.query(
      `INSERT INTO rolepermission (role_id, permission_type, game_id)
       VALUES ($1, $2, $3)
       RETURNING permission_id, permission_type, game_id`,
      [role_id, permission_type, game_id || null]
    );

    // Get game name for response/audit
    let gameName = null;
    if (game_id) {
      const gameInfo = await req.db.query('SELECT game_name FROM game WHERE game_id = $1', [game_id]);
      if (gameInfo.rows.length > 0) {
        gameName = gameInfo.rows[0].game_name;
      }
    }

    // Create audit log
    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'add_role_permission',
      targetUniId: parseInt(uni_id),
      actionDetails: {
        role_id: parseInt(role_id),
        role_name: roleCheck.rows[0].role_name,
        permission_type,
        game_id: game_id || null,
        game_name: gameName
      },
      ipAddress: getClientIp(req)
    });

    res.status(201).json({
      success: true,
      message: 'Permission added to role',
      permission: {
        ...result.rows[0],
        game_name: gameName
      }
    });
  } catch (error) {
    logger.error('admin.committee.permission_add_failed', ctx(req, { event: 'admin.committee.permission_add_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to add permission' });
  }
});

/**
 * DELETE /api/admin/universities/:uni_id/roles/:role_id/permissions/:permission_id
 * Remove a permission from a role
 */
router.delete('/universities/:uni_id/roles/:role_id/permissions/:permission_id', validate(UniIdParams.merge(RoleIdParams).merge(PermissionIdParams), 'params'), async (req, res) => {
  const { uni_id, role_id, permission_id } = req.params;

  try {
    // Verify role belongs to this university
    const roleCheck = await req.db.query(
      'SELECT role_name FROM committeerole WHERE role_id = $1 AND uni_id = $2',
      [role_id, uni_id]
    );

    if (roleCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Role not found' });
    }

    // Prevent removing permissions from President role
    if (roleCheck.rows[0].is_president === true) {
      return res.status(400).json({ error: 'Cannot remove permissions from President role' });
    }

    // Delete permission
    const result = await req.db.query(
      'DELETE FROM rolepermission WHERE permission_id = $1 AND role_id = $2 RETURNING *',
      [permission_id, role_id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Permission not found' });
    }

    // Get game name for audit log
    let gameName = null;
    if (result.rows[0].game_id) {
      const gameInfo = await req.db.query('SELECT game_name FROM game WHERE game_id = $1', [result.rows[0].game_id]);
      if (gameInfo.rows.length > 0) {
        gameName = gameInfo.rows[0].game_name;
      }
    }

    // Create audit log
    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'remove_role_permission',
      targetUniId: parseInt(uni_id),
      actionDetails: {
        role_id: parseInt(role_id),
        role_name: roleCheck.rows[0].role_name,
        permission_type: result.rows[0].permission_type,
        game_id: result.rows[0].game_id,
        game_name: gameName
      },
      ipAddress: getClientIp(req)
    });

    res.json({
      success: true,
      message: 'Permission removed from role'
    });
  } catch (error) {
    logger.error('admin.committee.permission_remove_failed', ctx(req, { event: 'admin.committee.permission_remove_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to remove permission' });
  }
});

/**
 * POST /api/admin/committee-roles/assign
 * Assign a committee role to a user
 * Body: { user_id, role_id }
 */
router.post('/committee-roles/assign', validate(AssignRoleBody), async (req, res) => {
  const { user_id, role_id } = req.body;

  try {
    // Check if user exists and get their info
    const userResult = await req.db.query(
      'SELECT user_id, username, display_name, uni_id FROM "User" WHERE user_id = $1',
      [user_id]
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const user = userResult.rows[0];

    // Check if role exists and get its info (join uni_name for notification body)
    const roleResult = await req.db.query(
      `SELECT cr.role_id, cr.role_name, cr.uni_id, cr.is_president, u.uni_name
       FROM CommitteeRole cr
       JOIN University u ON u.uni_id = cr.uni_id
       WHERE cr.role_id = $1`,
      [role_id]
    );

    if (roleResult.rows.length === 0) {
      return res.status(404).json({ error: 'Role not found' });
    }

    const role = roleResult.rows[0];

    // Verify user belongs to the same university as the role
    if (user.uni_id !== role.uni_id) {
      return res.status(400).json({
        error: 'User and role must belong to the same university'
      });
    }

    // Check if user already has this role actively assigned
    const activeAssignment = await req.db.query(
      'SELECT * FROM UserCommitteeRole WHERE user_id = $1 AND role_id = $2 AND is_active = TRUE',
      [user_id, role_id]
    );

    if (activeAssignment.rows.length > 0) {
      return res.status(400).json({
        error: 'User is already assigned to this role'
      });
    }

    // Check if role is President and if there's already an active president
    if (role.is_president === true) {
      const existingPresident = await req.db.query(
        `SELECT u.user_id, u.username, u.display_name, ucr.assigned_at
         FROM UserCommitteeRole ucr
         JOIN "User" u ON ucr.user_id = u.user_id
         JOIN CommitteeRole cr ON ucr.role_id = cr.role_id
         WHERE cr.uni_id = $1
           AND cr.is_president = TRUE
           AND ucr.is_active = TRUE
           AND ucr.user_id != $2`,
        [role.uni_id, user_id]
      );

      if (existingPresident.rows.length > 0) {
        const current = existingPresident.rows[0];
        return res.status(400).json({
          error: 'Only one president allowed per society',
          message: `${current.display_name} (@${current.username}) is already serving as President. Please end their term before assigning a new president.`,
          currentPresident: {
            user_id: current.user_id,
            username: current.username,
            display_name: current.display_name,
            assigned_at: current.assigned_at
          }
        });
      }
    }

    // Assign the role
    await req.db.query(
      `INSERT INTO UserCommitteeRole (user_id, role_id, assigned_at, is_active)
       VALUES ($1, $2, CURRENT_TIMESTAMP, TRUE)`,
      [user_id, role_id]
    );

    // Notify the user they've been added to the committee
    await req.db.query(
      `INSERT INTO notification (user_id, uni_id, notification_type, title, body, link_url)
       VALUES ($1, $2, 'committee_added', $3, $4, '/committee')`,
      [
        user_id,
        role.uni_id,
        `You've been added to the committee`,
        `You've been assigned the role of ${role.role_name} at ${role.uni_name}. Click to access your committee portal.`
      ]
    );

    // Create audit log
    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'assign_committee_role',
      targetUserId: parseInt(user_id),
      targetUniId: role.uni_id,
      actionDetails: {
        role_name: role.role_name,
        username: user.username
      },
      ipAddress: getClientIp(req)
    });

    res.status(201).json({
      message: 'Role assigned successfully',
      assignment: {
        user_id,
        role_id,
        username: user.username,
        display_name: user.display_name,
        role_name: role.role_name
      }
    });
  } catch (error) {
    logger.error('admin.committee.role_assign_failed', ctx(req, { event: 'admin.committee.role_assign_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to assign role' });
  }
});

// ============================================================================
// TEAM MANAGEMENT
// ============================================================================

/**
 * GET /api/admin/teams
 * List all teams with filters
 * Query params: uni_id, game_id, team_type, search
 */
router.get('/teams', async (req, res) => {
  const { uni_id, game_id, team_type, search, include_inactive } = req.query;

  try {
    const conditions = include_inactive === 'true' ? [] : ['t.is_active = TRUE'];
    const values = [];
    let paramCount = 1;

    if (uni_id) {
      conditions.push(`t.uni_id = $${paramCount++}`);
      values.push(uni_id);
    }
    if (game_id) {
      conditions.push(`t.game_id = $${paramCount++}`);
      values.push(game_id);
    }
    if (team_type) {
      conditions.push(`t.team_type = $${paramCount++}`);
      values.push(team_type);
    }
    if (search) {
      conditions.push(`t.team_name ILIKE $${paramCount++}`);
      values.push(`%${search}%`);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const result = await req.db.query(
      `SELECT
        t.team_id,
        t.team_name,
        t.is_active,
        CASE
          WHEN EXISTS (
            SELECT 1 FROM TeamUser tu
            JOIN "User" u ON tu.user_id = u.user_id
            WHERE tu.team_id = t.team_id AND tu.is_active = TRUE AND u.is_alumni = TRUE
          ) THEN 'alumni'
          ELSE 'student'
        END as team_type,
        t.team_rating,
        t.nse_link,
        t.nuel_link,
        t.created_at,
        t.uni_id,
        uni.uni_name,
        uni.society_name,
        t.game_id,
        g.game_name,
        t.captain_id,
        captain.username as captain_username,
        captain.display_name as captain_name,
        (SELECT COUNT(*) FROM TeamUser tm WHERE tm.team_id = t.team_id AND tm.is_active = TRUE) as member_count
      FROM Team t
      JOIN University uni ON t.uni_id = uni.uni_id
      JOIN Game g ON t.game_id = g.game_id
      LEFT JOIN "User" captain ON t.captain_id = captain.user_id
      ${whereClause}
      ORDER BY uni.uni_name, g.game_name, t.team_name`,
      values
    );

    res.json({ teams: result.rows });
  } catch (error) {
    logger.error('admin.teams.fetch_failed', ctx(req, { event: 'admin.teams.fetch_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to fetch teams' });
  }
});

/**
 * POST /api/admin/teams
 * Create a new team
 */
router.post('/teams', validate(TeamBody), async (req, res) => {
  const { team_name, nse_link, nuel_link, uni_id, game_id, captain_id, team_rating } = req.body;

  try {
    // Check if team name already exists for this uni/game combination
    const existing = await req.db.query(
      'SELECT team_id FROM Team WHERE uni_id = $1 AND game_id = $2 AND team_name = $3',
      [uni_id, game_id, team_name]
    );

    if (existing.rows.length > 0) {
      return res.status(409).json({
        error: 'A team with this name already exists for this university and game'
      });
    }

    const result = await req.db.query(
      `INSERT INTO Team (team_name, team_type, nse_link, nuel_link, uni_id, game_id, captain_id, team_rating)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [team_name, 'student', nse_link || null, nuel_link || null, uni_id, game_id, captain_id || null, team_rating || null]
    );

    const newTeam = result.rows[0];

    // Create audit log
    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'create_team',
      targetUniId: parseInt(uni_id),
      actionDetails: { team_name, team_type: 'student', game_id },
      ipAddress: getClientIp(req)
    });

    res.status(201).json({ team: newTeam });
  } catch (error) {
    logger.error('admin.team.create_failed', ctx(req, { event: 'admin.team.create_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to create team' });
  }
});

/**
 * PUT /api/admin/teams/:team_id
 * Update a team
 */
router.put('/teams/:team_id', validate(TeamIdParams, 'params'), validate(TeamUpdateBody), async (req, res) => {
  const { team_id } = req.params;
  const { team_name, nse_link, nuel_link, captain_id, team_rating } = req.body;

  try {
    // Check if team exists
    const existing = await req.db.query(
      'SELECT * FROM Team WHERE team_id = $1',
      [team_id]
    );

    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Team not found' });
    }

    // Build update query
    const updates = [];
    const values = [];
    let paramCount = 1;

    if (team_name !== undefined) {
      updates.push(`team_name = $${paramCount++}`);
      values.push(team_name);
    }
    if (nse_link !== undefined) {
      updates.push(`nse_link = $${paramCount++}`);
      values.push(nse_link || null);
    }
    if (nuel_link !== undefined) {
      updates.push(`nuel_link = $${paramCount++}`);
      values.push(nuel_link || null);
    }
    if (captain_id !== undefined) {
      updates.push(`captain_id = $${paramCount++}`);
      values.push(captain_id || null);
    }
    if (team_rating !== undefined) {
      updates.push(`team_rating = $${paramCount++}`);
      values.push(team_rating || null);
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No fields to update' });
    }

    values.push(team_id);
    const result = await req.db.query(
      `UPDATE Team SET ${updates.join(', ')} WHERE team_id = $${paramCount} RETURNING *`,
      values
    );

    // Create audit log
    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'update_team',
      actionDetails: { team_id: parseInt(team_id), changes: req.body },
      ipAddress: getClientIp(req)
    });

    res.json({ team: result.rows[0] });
  } catch (error) {
    logger.error('admin.team.update_failed', ctx(req, { event: 'admin.team.update_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to update team' });
  }
});

/**
 * DELETE /api/admin/teams/:team_id
 * Delete a team
 */
router.delete('/teams/:team_id', validate(TeamIdParams, 'params'), async (req, res) => {
  const { team_id } = req.params;

  try {
    // Check if team exists
    const team = await req.db.query(
      `SELECT t.*, g.game_name, uni.uni_name
       FROM Team t
       JOIN Game g ON t.game_id = g.game_id
       JOIN University uni ON t.uni_id = uni.uni_id
       WHERE t.team_id = $1`,
      [team_id]
    );

    if (team.rows.length === 0) {
      return res.status(404).json({ error: 'Team not found' });
    }

    const teamData = team.rows[0];

    // Delete the team
    await req.db.query('DELETE FROM Team WHERE team_id = $1', [team_id]);

    // Create audit log
    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'delete_team',
      targetUniId: teamData.uni_id,
      actionDetails: {
        team_id: parseInt(team_id),
        team_name: teamData.team_name,
        game_name: teamData.game_name,
        university_name: teamData.uni_name
      },
      ipAddress: getClientIp(req)
    });

    res.json({ message: 'Team deleted successfully' });
  } catch (error) {
    logger.error('admin.team.delete_failed', ctx(req, { event: 'admin.team.delete_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to delete team' });
  }
});

/**
 * PATCH /api/admin/teams/:team_id/active
 * Activate or deactivate a team.
 */
router.patch('/teams/:team_id/active', validate(TeamIdParams, 'params'), validate(TeamActiveBody), async (req, res) => {
  const { team_id } = req.params;
  const { is_active } = req.body;

  try {
    const result = await req.db.query(
      'UPDATE team SET is_active = $1 WHERE team_id = $2 RETURNING team_id, team_name, is_active',
      [is_active, team_id]
    );
    if (!result.rows.length) return res.status(404).json({ error: 'Team not found' });

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: is_active ? 'activate_team' : 'deactivate_team',
      actionDetails: { team_id: parseInt(team_id), team_name: result.rows[0].team_name },
      ipAddress: getClientIp(req)
    });

    res.json({ team: result.rows[0] });
  } catch (error) {
    logger.error('admin.team.active_toggle_failed', ctx(req, { event: 'admin.team.active_toggle_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to update team' });
  }
});

/**
 * GET /api/admin/games
 * Get list of all games with configuration
 */
router.get('/games', async (req, res) => {
  try {
    const result = await req.db.query(
      'SELECT game_id, game_name, team_size, role_config FROM Game ORDER BY game_name ASC'
    );
    res.json({ games: result.rows });
  } catch (error) {
    logger.error('admin.games.fetch_failed', ctx(req, { event: 'admin.games.fetch_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to fetch games' });
  }
});

/**
 * GET /api/admin/games/:game_id
 * Get a single game with configuration
 */
router.get('/games/:game_id', validate(GameIdParams, 'params'), async (req, res) => {
  const { game_id } = req.params;
  try {
    const result = await req.db.query(
      'SELECT game_id, game_name, team_size, role_config FROM Game WHERE game_id = $1',
      [game_id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Game not found' });
    }
    res.json({ game: result.rows[0] });
  } catch (error) {
    logger.error('admin.game.detail_failed', ctx(req, { event: 'admin.game.detail_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to fetch game' });
  }
});

/**
 * GET /api/admin/university-users/:uni_id
 * Get users for a specific university (for captain selection)
 */
router.get('/university-users/:uni_id', validate(UniIdParams, 'params'), async (req, res) => {
  const { uni_id } = req.params;

  try {
    const result = await req.db.query(
      `SELECT
        u.user_id,
        u.username,
        u.display_name,
        u.avatar_url
       FROM "User" u
       WHERE u.uni_id = $1
       ORDER BY u.display_name ASC`,
      [uni_id]
    );
    res.json({ users: result.rows });
  } catch (error) {
    logger.error('admin.university_users.fetch_failed', ctx(req, { event: 'admin.university_users.fetch_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to fetch university users' });
  }
});

// ============================================================================
// ANALYTICS & AUDIT LOGS
// ============================================================================

/**
 * GET /api/admin/stats
 * Platform-wide statistics
 */
router.get('/stats', async (req, res) => {
  try {
    const stats = {};

    // Total universities
    const uniCount = await req.db.query('SELECT COUNT(*) FROM University');
    stats.universities = parseInt(uniCount.rows[0].count);

    // Total users
    const userCount = await req.db.query('SELECT COUNT(*) FROM "User"');
    stats.users = parseInt(userCount.rows[0].count);

    // Verified users
    const verifiedCount = await req.db.query('SELECT COUNT(*) FROM "User" WHERE verified = TRUE');
    stats.verifiedUsers = parseInt(verifiedCount.rows[0].count);

    // Platform admins
    const adminCount = await req.db.query('SELECT COUNT(*) FROM "User" WHERE is_platform_admin = TRUE');
    stats.admins = parseInt(adminCount.rows[0].count);

    // Teams
    const teamCount = await req.db.query('SELECT COUNT(*) FROM Team');
    stats.teams = parseInt(teamCount.rows[0].count);

    // Active committee members
    const committeeCount = await req.db.query('SELECT COUNT(DISTINCT user_id) FROM UserCommitteeRole WHERE is_active = TRUE');
    stats.activeCommitteeMembers = parseInt(committeeCount.rows[0].count);

    // Premium counts
    const premiumUsersCount = await req.db.query('SELECT COUNT(*) FROM "User" WHERE is_premium = TRUE');
    stats.premium_users = parseInt(premiumUsersCount.rows[0].count);

    const premiumUnisCount = await req.db.query('SELECT COUNT(*) FROM University WHERE is_premium = TRUE');
    stats.premium_universities = parseInt(premiumUnisCount.rows[0].count);

    res.json({ stats });
  } catch (error) {
    logger.error('admin.stats.fetch_failed', ctx(req, { event: 'admin.stats.fetch_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to fetch statistics' });
  }
});

/**
 * GET /api/admin/audit-logs
 * View admin action audit logs
 * Query params: admin_user_id, action_type, start_date, end_date, page, limit
 */
router.get('/audit-logs', async (req, res) => {
  const {
    admin_user_id,
    action_type,
    start_date,
    end_date,
    page = 1,
    limit = 50
  } = req.query;

  try {
    const conditions = [];
    const values = [];
    let paramCount = 1;

    if (admin_user_id) {
      conditions.push(`admin_user_id = $${paramCount++}`);
      values.push(admin_user_id);
    }
    if (action_type) {
      conditions.push(`action_type = $${paramCount++}`);
      values.push(action_type);
    }
    if (start_date) {
      conditions.push(`created_at >= $${paramCount++}`);
      values.push(start_date);
    }
    if (end_date) {
      conditions.push(`created_at <= $${paramCount++}`);
      values.push(end_date);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // Get total count
    const countResult = await req.db.query(
      `SELECT COUNT(*) FROM AdminAuditLog ${whereClause}`,
      values
    );
    const total = parseInt(countResult.rows[0].count);

    // Get paginated logs
    const offset = (page - 1) * limit;
    values.push(limit, offset);

    const result = await req.db.query(
      `SELECT
        aal.log_id,
        aal.admin_user_id,
        au.username as admin_username,
        au.display_name as admin_display_name,
        aal.action_type,
        aal.target_user_id,
        tu.username as target_username,
        aal.target_uni_id,
        uni.uni_name as target_uni_name,
        aal.action_details,
        aal.ip_address,
        aal.created_at
      FROM AdminAuditLog aal
      LEFT JOIN "User" au ON aal.admin_user_id = au.user_id
      LEFT JOIN "User" tu ON aal.target_user_id = tu.user_id
      LEFT JOIN University uni ON aal.target_uni_id = uni.uni_id
      ${whereClause}
      ORDER BY aal.created_at DESC
      LIMIT $${paramCount} OFFSET $${paramCount + 1}`,
      values
    );

    res.json({
      logs: result.rows,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    logger.error('admin.audit_logs.fetch_failed', ctx(req, { event: 'admin.audit_logs.fetch_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to fetch audit logs' });
  }
});

// ============================================================================
// Game Characters Management
// ============================================================================

/**
 * GET /api/admin/games/:game_id/characters
 * Get all characters for a game (admin view - includes inactive)
 */
router.get('/games/:game_id/characters', validate(GameIdParams, 'params'), async (req, res) => {
  const { game_id } = req.params;

  try {
    const result = await req.db.query(
      `SELECT
        gc.character_id,
        gc.character_name,
        gc.character_type,
        gc.icon_url,
        gc.is_active,
        gc.display_order,
        gc.created_at,
        g.game_name
       FROM GameCharacter gc
       JOIN Game g ON gc.game_id = g.game_id
       WHERE gc.game_id = $1
       ORDER BY gc.display_order, gc.character_name`,
      [game_id]
    );

    res.json({ characters: result.rows });
  } catch (error) {
    logger.error('admin.characters.fetch_failed', ctx(req, { event: 'admin.characters.fetch_failed', error: error?.message || String(error) }));
    res.status(500).json({
      error: 'Failed to fetch characters',
      message: 'An error occurred while retrieving character data'
    });
  }
});

/**
 * POST /api/admin/games/:game_id/characters
 * Add new character to a game
 */
router.post('/games/:game_id/characters', validate(GameIdParams, 'params'), validate(CharacterBody), async (req, res) => {
  const { game_id } = req.params;
  const { character_name, character_type, icon_url, display_order } = req.body;

  try {
    // Check if game exists
    const gameCheck = await req.db.query(
      'SELECT game_id, game_name FROM Game WHERE game_id = $1',
      [game_id]
    );

    if (gameCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Game not found' });
    }

    const game = gameCheck.rows[0];

    // Insert new character
    const result = await req.db.query(
      `INSERT INTO GameCharacter (
        game_id,
        character_name,
        character_type,
        icon_url,
        display_order,
        is_active
      ) VALUES ($1, $2, $3, $4, $5, TRUE)
      RETURNING character_id, character_name, character_type, icon_url, display_order, is_active, created_at`,
      [
        game_id,
        character_name.trim(),
        character_type?.trim() || null,
        icon_url?.trim() || null,
        display_order || 0
      ]
    );

    const character = result.rows[0];

    // Log to audit trail
    await createAuditLog(req.db, { adminUserId: req.session.userId, actionType: 'create_game_character', actionDetails: { character_id: character.character_id, character_name: character.character_name, game_name: game.game_name } });

    res.status(201).json({
      success: true,
      character
    });
  } catch (error) {
    logger.error('admin.character.create_failed', ctx(req, { event: 'admin.character.create_failed', error: error?.message || String(error) }));

    // Handle unique constraint violation
    if (error.code === '23505') {
      return res.status(409).json({
        error: 'Character already exists',
        message: 'A character with this name already exists for this game'
      });
    }

    res.status(500).json({
      error: 'Failed to create character',
      message: 'An error occurred while creating the character'
    });
  }
});

/**
 * PUT /api/admin/games/:game_id/characters/:character_id
 * Update an existing character
 */
router.put('/games/:game_id/characters/:character_id', validate(GameIdParams.merge(CharacterIdParams), 'params'), validate(CharacterUpdateBody), async (req, res) => {
  const { game_id, character_id } = req.params;
  const { character_name, character_type, icon_url, display_order, is_active } = req.body;

  try {
    // Get existing character data
    const existingResult = await req.db.query(
      `SELECT gc.*, g.game_name
       FROM GameCharacter gc
       JOIN Game g ON gc.game_id = g.game_id
       WHERE gc.character_id = $1 AND gc.game_id = $2`,
      [character_id, game_id]
    );

    if (existingResult.rows.length === 0) {
      return res.status(404).json({ error: 'Character not found' });
    }

    const oldData = existingResult.rows[0];

    // Build update query dynamically
    const updates = [];
    const values = [];
    let paramCount = 1;

    if (character_name !== undefined) {
      updates.push(`character_name = $${paramCount}`);
      values.push(character_name.trim());
      paramCount++;
    }

    if (character_type !== undefined) {
      updates.push(`character_type = $${paramCount}`);
      values.push(character_type?.trim() || null);
      paramCount++;
    }

    if (icon_url !== undefined) {
      updates.push(`icon_url = $${paramCount}`);
      values.push(icon_url?.trim() || null);
      paramCount++;
    }

    if (display_order !== undefined) {
      updates.push(`display_order = $${paramCount}`);
      values.push(display_order);
      paramCount++;
    }

    if (is_active !== undefined) {
      updates.push(`is_active = $${paramCount}`);
      values.push(is_active);
      paramCount++;
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No fields to update' });
    }

    // Add character_id and game_id to values
    values.push(character_id);
    values.push(game_id);

    const result = await req.db.query(
      `UPDATE GameCharacter
       SET ${updates.join(', ')}
       WHERE character_id = $${paramCount} AND game_id = $${paramCount + 1}
       RETURNING character_id, character_name, character_type, icon_url, display_order, is_active, created_at`,
      values
    );

    const updatedCharacter = result.rows[0];

    // Log to audit trail
    await createAuditLog(req.db, { adminUserId: req.session.userId, actionType: 'update_game_character', actionDetails: { character_id, character_name: updatedCharacter.character_name, game_name: oldData.game_name } });

    res.json({
      success: true,
      character: updatedCharacter
    });
  } catch (error) {
    logger.error('admin.character.update_failed', ctx(req, { event: 'admin.character.update_failed', error: error?.message || String(error) }));

    // Handle unique constraint violation
    if (error.code === '23505') {
      return res.status(409).json({
        error: 'Character name already exists',
        message: 'A character with this name already exists for this game'
      });
    }

    res.status(500).json({
      error: 'Failed to update character',
      message: 'An error occurred while updating the character'
    });
  }
});

/**
 * DELETE /api/admin/games/:game_id/characters/:character_id
 * Soft delete a character (set is_active = false)
 */
router.delete('/games/:game_id/characters/:character_id', validate(GameIdParams.merge(CharacterIdParams), 'params'), async (req, res) => {
  const { game_id, character_id } = req.params;

  try {
    // Get character data before deletion
    const existingResult = await req.db.query(
      `SELECT gc.*, g.game_name
       FROM GameCharacter gc
       JOIN Game g ON gc.game_id = g.game_id
       WHERE gc.character_id = $1 AND gc.game_id = $2`,
      [character_id, game_id]
    );

    if (existingResult.rows.length === 0) {
      return res.status(404).json({ error: 'Character not found' });
    }

    const character = existingResult.rows[0];

    // Soft delete (set is_active = false)
    await req.db.query(
      'UPDATE GameCharacter SET is_active = FALSE WHERE character_id = $1 AND game_id = $2',
      [character_id, game_id]
    );

    // Log to audit trail
    await createAuditLog(req.db, { adminUserId: req.session.userId, actionType: 'delete_game_character', actionDetails: { character_id, character_name: character.character_name, game_name: character.game_name } });

    res.json({
      success: true,
      message: 'Character deactivated successfully'
    });
  } catch (error) {
    logger.error('admin.character.delete_failed', ctx(req, { event: 'admin.character.delete_failed', error: error?.message || String(error) }));
    res.status(500).json({
      error: 'Failed to delete character',
      message: 'An error occurred while deleting the character'
    });
  }
});

/**
 * GET /api/admin/reports
 * Paginated list of platform reports, filterable by status and type.
 */
router.get('/reports', requirePlatformAdmin, async (req, res) => {
  const { status, type, page = '1', limit = '25' } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(limit);

  const conditions = [];
  const params = [];

  if (status) {
    params.push(status);
    conditions.push(`pr.status = $${params.length}`);
  }
  if (type) {
    params.push(type);
    conditions.push(`pr.report_type = $${params.length}`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  try {
    const countRes = await req.db.query(
      `SELECT COUNT(*) FROM platform_report pr ${where}`,
      params
    );
    const total = parseInt(countRes.rows[0].count);

    const paramsCopy = [...params];
    paramsCopy.push(parseInt(limit), offset);

    const result = await req.db.query(
      `SELECT
         pr.report_id, pr.report_type, pr.target_id, pr.reason, pr.description,
         pr.status, pr.created_at, pr.resolved_at, pr.resolution_note,
         reporter.user_id AS reporter_id, reporter.username AS reporter_username,
         reporter.display_name AS reporter_display_name,
         resolver.username AS resolver_username
       FROM platform_report pr
       JOIN "User" reporter ON reporter.user_id = pr.reported_by
       LEFT JOIN "User" resolver ON resolver.user_id = pr.resolved_by
       ${where}
       ORDER BY pr.created_at DESC
       LIMIT $${paramsCopy.length - 1} OFFSET $${paramsCopy.length}`,
      paramsCopy
    );
    res.json({ reports: result.rows, total, page: parseInt(page), limit: parseInt(limit) });
  } catch (error) {
    logger.error('admin.reports.fetch_failed', ctx(req, { event: 'admin.reports.fetch_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to fetch reports' });
  }
});

/**
 * PUT /api/admin/reports/:report_id
 * Update report status / resolution note.
 */
router.put('/reports/:report_id', requirePlatformAdmin, validate(ReportIdParams, 'params'), validate(ReportUpdateBody), async (req, res) => {
  const { report_id } = req.params;
  const { status, resolution_note } = req.body;

  try {
    const isClosing = status === 'resolved' || status === 'dismissed';
    const result = await req.db.query(
      `UPDATE platform_report
       SET status = $1,
           resolution_note = $2,
           resolved_by = CASE WHEN $3 THEN $4 ELSE resolved_by END,
           resolved_at  = CASE WHEN $3 THEN NOW() ELSE resolved_at END
       WHERE report_id = $5
       RETURNING *`,
      [status, resolution_note || null, isClosing, req.session.userId, report_id]
    );
    if (!result.rows.length) return res.status(404).json({ error: 'Report not found' });

    if (isClosing) {
      const rep = result.rows[0];
      sendEmailIfPreferred(req.db, rep.reported_by, 'report_received', () =>
        buildReportReceivedEmail({ reportType: rep.report_type, status: rep.status, resolutionNote: rep.resolution_note || null })
      );
    }

    res.json({ report: result.rows[0] });
  } catch (error) {
    logger.error('admin.report.update_failed', ctx(req, { event: 'admin.report.update_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to update report' });
  }
});

/**
 * GET /api/admin/server-logs
 * View application-level server logs (warn/error) captured by Winston.
 * Query params: level, category, search, start_date, end_date, status_code, method, page, limit
 */
router.get('/server-logs', requirePlatformAdmin, async (req, res) => {
  const {
    level,
    category,
    search,
    start_date,
    end_date,
    status_code,
    method,
    page = 1,
    limit = 50,
  } = req.query;

  const safeLimit = Math.min(Math.max(parseInt(limit) || 50, 1), 200);
  const safePage = Math.max(parseInt(page) || 1, 1);
  const offset = (safePage - 1) * safeLimit;

  try {
    const conditions = [];
    const values = [];
    let p = 1;

    const VALID_LEVELS = ['error', 'warn', 'info', 'http', 'debug'];
    if (level && VALID_LEVELS.includes(level)) {
      conditions.push(`level = $${p++}`);
      values.push(level);
    }
    const VALID_CATEGORIES = ['discord', 'http', 'trial', 'team', 'auth', 'welfare', 'system', 'scrim'];
    if (category && VALID_CATEGORIES.includes(category)) {
      conditions.push(`category = $${p++}`);
      values.push(category);
    }
    if (search) {
      conditions.push(`(message ILIKE $${p} OR meta::text ILIKE $${p})`);
      p++;
      values.push(`%${search.slice(0, 100)}%`);
    }
    if (start_date) {
      conditions.push(`created_at >= $${p++}`);
      values.push(start_date);
    }
    if (end_date) {
      conditions.push(`created_at <= $${p++}`);
      values.push(end_date);
    }
    // status_code: exact match ("404") or range prefix ("4xx", "5xx")
    if (status_code) {
      const exact = parseInt(status_code);
      const rangeMatch = /^([2-5])xx$/i.exec(status_code);
      if (!isNaN(exact) && exact >= 100 && exact <= 599) {
        conditions.push(`(meta->>'status')::int = $${p++}`);
        values.push(exact);
      } else if (rangeMatch) {
        const base = parseInt(rangeMatch[1]) * 100;
        conditions.push(`(meta->>'status')::int BETWEEN $${p} AND $${p + 1}`);
        p += 2;
        values.push(base, base + 99);
      }
    }
    // method: exact HTTP verb filter (uppercase enforced)
    const HTTP_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];
    if (method && HTTP_METHODS.includes(method.toUpperCase())) {
      conditions.push(`meta->>'method' = $${p++}`);
      values.push(method.toUpperCase());
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const countResult = await req.db.query(
      `SELECT COUNT(*) FROM server_log ${where}`,
      values
    );
    const total = parseInt(countResult.rows[0].count);

    values.push(safeLimit, offset);
    const result = await req.db.query(
      `SELECT id, level, category, message, meta, created_at
       FROM server_log
       ${where}
       ORDER BY created_at DESC
       LIMIT $${p} OFFSET $${p + 1}`,
      values
    );

    res.json({
      logs: result.rows,
      pagination: { page: safePage, limit: safeLimit, total, pages: Math.ceil(total / safeLimit) },
    });
  } catch (error) {
    logger.error('admin.server_logs.fetch_failed', ctx(req, { event: 'admin.server_logs.fetch_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to fetch server logs' });
  }
});

/**
 * DELETE /api/admin/server-logs
 * Clear all server logs (or logs older than N days via ?older_than_days=7).
 */
router.delete('/server-logs', requirePlatformAdmin, async (req, res) => {
  const days = parseInt(req.query.older_than_days);
  try {
    if (days && days > 0) {
      await req.db.query(
        `DELETE FROM server_log WHERE created_at < NOW() - ($1 || ' days')::interval`,
        [days]
      );
    } else {
      await req.db.query('TRUNCATE server_log');
    }
    res.json({ success: true });
  } catch (error) {
    logger.error('admin.server_logs.clear_failed', ctx(req, { event: 'admin.server_logs.clear_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to clear server logs' });
  }
});

// ============================================================================
// Template Management
// ============================================================================

/**
 * GET /api/admin/templates
 * List all templates with pagination, search, and filtering.
 */
router.get('/templates', async (req, res) => {
  const {
    search,
    game_id,
    official_only,
    featured_only,
    page = 1,
    limit = 20,
  } = req.query;

  const offset = (parseInt(page) - 1) * parseInt(limit);
  const params = [];
  let paramIndex = 1;
  let whereClause = 'WHERE 1=1';

  if (search) {
    whereClause += ` AND (t.template_name ILIKE $${paramIndex} OR t.template_description ILIKE $${paramIndex})`;
    params.push(`%${search}%`);
    paramIndex++;
  }
  if (game_id) {
    whereClause += ` AND t.game_id = $${paramIndex++}`;
    params.push(parseInt(game_id));
  }
  if (official_only === 'true') {
    whereClause += ' AND t.is_official = TRUE';
  }
  if (featured_only === 'true') {
    whereClause += ' AND t.is_featured = TRUE';
  }

  try {
    const countResult = await req.db.query(
      `SELECT COUNT(*) FROM TrialTemplate t ${whereClause}`,
      params
    );
    const totalCount = parseInt(countResult.rows[0].count);

    const result = await req.db.query(
      `SELECT
        t.template_id,
        t.template_name,
        t.template_description,
        t.game_id,
        g.game_name,
        t.is_official,
        t.is_featured,
        t.is_active,
        t.upvote_count,
        t.usage_count,
        t.created_at,
        u.username AS creator_name,
        u.user_id AS creator_id
      FROM TrialTemplate t
      JOIN Game g ON t.game_id = g.game_id
      LEFT JOIN "User" u ON t.created_by = u.user_id
      ${whereClause}
      ORDER BY t.is_official DESC, t.is_featured DESC, t.created_at DESC
      LIMIT $${paramIndex++} OFFSET $${paramIndex}`,
      [...params, parseInt(limit), offset]
    );

    res.json({
      templates: result.rows,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: totalCount,
        totalPages: Math.ceil(totalCount / parseInt(limit)),
      },
    });
  } catch (error) {
    logger.error('admin.templates.fetch_failed', ctx(req, { event: 'admin.templates.fetch_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to fetch templates' });
  }
});

/**
 * PUT /api/admin/templates/:id/flags
 * Set is_official and/or is_featured flags on a template.
 * Body: { is_official?: boolean, is_featured?: boolean }
 */
router.put('/templates/:id/flags', validate(IdParams, 'params'), validate(TemplateFlagsBody), async (req, res) => {
  const { id } = req.params;
  const { is_official, is_featured } = req.body;

  if (is_official === undefined && is_featured === undefined) {
    return res.status(400).json({ error: 'Provide at least one flag to update (is_official or is_featured)' });
  }

  try {
    const templateCheck = await req.db.query(
      'SELECT template_id, template_name, is_official, is_featured FROM TrialTemplate WHERE template_id = $1',
      [id]
    );

    if (templateCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Template not found' });
    }

    const current = templateCheck.rows[0];
    const updates = [];
    const params = [];
    let paramIndex = 1;

    if (is_official !== undefined) {
      updates.push(`is_official = $${paramIndex++}`);
      params.push(Boolean(is_official));
    }
    if (is_featured !== undefined) {
      updates.push(`is_featured = $${paramIndex++}`);
      params.push(Boolean(is_featured));
    }

    params.push(id);
    await req.db.query(
      `UPDATE TrialTemplate SET ${updates.join(', ')} WHERE template_id = $${paramIndex}`,
      params
    );

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'update_template_flags',
      actionDetails: {
        template_id: parseInt(id),
        template_name: current.template_name,
        changes: { is_official, is_featured },
        previous: { is_official: current.is_official, is_featured: current.is_featured },
      },
      ipAddress: getClientIp(req),
    });

    logger.info('admin.templates.flags_updated', ctx(req, {
      event: 'admin.templates.flags_updated',
      template_id: id,
      is_official,
      is_featured,
    }));

    res.json({ success: true, message: 'Template flags updated' });
  } catch (error) {
    logger.error('admin.templates.flags_update_failed', ctx(req, { event: 'admin.templates.flags_update_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to update template flags' });
  }
});

/**
 * DELETE /api/admin/templates/:id
 * Force-delete any template (including official ones). Requires platform admin.
 */
router.delete('/templates/:id', validate(IdParams, 'params'), async (req, res) => {
  const { id } = req.params;

  try {
    const templateCheck = await req.db.query(
      'SELECT template_id, template_name, is_official FROM TrialTemplate WHERE template_id = $1',
      [id]
    );

    if (templateCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Template not found' });
    }

    const template = templateCheck.rows[0];

    await req.db.query('DELETE FROM TrialTemplate WHERE template_id = $1', [id]);

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'delete_template',
      actionDetails: {
        template_id: parseInt(id),
        template_name: template.template_name,
        was_official: template.is_official,
      },
      ipAddress: getClientIp(req),
    });

    logger.info('admin.templates.deleted', ctx(req, {
      event: 'admin.templates.deleted',
      template_id: id,
      template_name: template.template_name,
      was_official: template.is_official,
    }));

    res.json({ success: true, message: 'Template deleted' });
  } catch (error) {
    logger.error('admin.templates.delete_failed', ctx(req, { event: 'admin.templates.delete_failed', error: error?.message || String(error) }));
    res.status(500).json({ error: 'Failed to delete template' });
  }
});

// ============================================================================
// BACKUP MANAGEMENT
// ============================================================================

/**
 * GET /api/admin/backups
 * List all backup files.
 */
router.get('/backups', requirePlatformAdmin, async (req, res) => {
  try {
    const result = await req.db.query(
      'SELECT * FROM backup_file ORDER BY created_at DESC LIMIT 100'
    );
    res.json({ backups: result.rows, total: result.rowCount });
  } catch (err) {
    logger.error('[admin/backups] fetch error', { error: err.message });
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/admin/backups/disk-status
 * Check available disk space in the backups directory.
 */
router.get('/backups/disk-status', requirePlatformAdmin, async (req, res) => {
  try {
    const stats = await statfs(BACKUPS_DIR);
    const available_bytes = stats.bfree * stats.bsize;
    const LOW_SPACE_MB = 500;
    res.json({
      available_bytes,
      available_mb: Math.floor(available_bytes / (1024 * 1024)),
      low_space: available_bytes < LOW_SPACE_MB * 1024 * 1024,
      threshold_mb: LOW_SPACE_MB,
    });
  } catch (err) {
    logger.error('[admin/backups] disk-status error', { error: err.message });
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/admin/backups/trigger
 * Manually trigger a new database backup.
 */
router.post('/backups/trigger', requirePlatformAdmin, validate(TriggerBackupBody), async (req, res) => {
  try {
    const existing = await req.db.query(
      "SELECT id FROM backup_file WHERE status = 'in_progress'"
    );
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'A backup is already in progress' });
    }

    const databaseUrl = process.env.DATABASE_URL || process.env.TEST_DATABASE_URL;
    if (!databaseUrl) {
      throw new Error('DATABASE_URL is not configured');
    }

    let dbName = 'unknown';
    try {
      dbName = new URL(databaseUrl).pathname.slice(1);
    } catch (_) {
      // Fallback for non-standard connection strings
    }

    const timestamp = new Date().toISOString().replace(/:/g, '-').replace(/\..+/, '');
    const filename = `manual_${timestamp}.sql.gz`;
    const filePath = path.join(BACKUPS_DIR, filename);

    const row = await req.db.query(
      `INSERT INTO backup_file (filename, file_path, type, status, triggered_by_user_id, database_name)
       VALUES ($1, $2, 'manual', 'in_progress', $3, $4) RETURNING *`,
      [filename, filePath, req.adminUser.userId, dbName]
    );

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'trigger_backup',
      actionDetails: { backup_id: row.rows[0].id, filename },
    });

    res.status(202).json({ backup: row.rows[0] });

    // Background execution - fire and forget
    runBackup(req.db, 'manual', req.adminUser.userId, row.rows[0].id)
      .catch((err) => {
        logger.error('[admin/backups] Manual backup failed', { error: err.message, backup_id: row.rows[0].id });
      });
  } catch (err) {
    logger.error('[admin/backups] trigger error', { error: err.message });
    return res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/admin/backups/:id/download
 * Download a completed backup file.
 */
router.get('/backups/:id/download', requirePlatformAdmin, validate(BackupIdParams, 'params'), async (req, res) => {
  try {
    const result = await req.db.query(
      "SELECT * FROM backup_file WHERE id = $1 AND status = 'completed'",
      [req.params.id]
    );
    if (!result.rows[0]) {
      return res.status(404).json({ error: 'Backup not found or not completed' });
    }
    const { file_path, filename } = result.rows[0];
    const safePath = path.resolve(BACKUPS_DIR, path.basename(file_path));
    if (!safePath.startsWith(path.resolve(BACKUPS_DIR))) {
      return res.status(400).json({ error: 'Invalid backup path' });
    }
    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'download_backup',
      actionDetails: { backup_id: Number(req.params.id), filename },
    });
    res.download(safePath, filename);
  } catch (err) {
    logger.error('[admin/backups] download error', { error: err.message });
    return res.status(500).json({ error: err.message });
  }
});

/**
 * DELETE /api/admin/backups/:id
 * Delete a backup record and its associated file.
 */
router.delete('/backups/:id', requirePlatformAdmin, validate(BackupIdParams, 'params'), async (req, res) => {
  try {
    const result = await req.db.query(
      'SELECT * FROM backup_file WHERE id = $1',
      [req.params.id]
    );
    if (!result.rows[0]) {
      return res.status(404).json({ error: 'Backup not found' });
    }
    const { file_path, filename } = result.rows[0];

    // Delete file from disk (ignore if already gone)
    try {
      await unlink(file_path);
    } catch (unlinkErr) {
      if (unlinkErr.code !== 'ENOENT') {
        logger.warn('[admin/backups] Could not delete backup file', { error: unlinkErr.message, file_path });
      }
    }

    await req.db.query('DELETE FROM backup_file WHERE id = $1', [req.params.id]);

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'delete_backup',
      actionDetails: { backup_id: Number(req.params.id), filename },
    });

    return res.json({ success: true });
  } catch (err) {
    logger.error('[admin/backups] delete error', { error: err.message });
    return res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/admin/server-stats
 * Returns Node.js process metrics, OS stats, disk usage, and backup folder stats.
 */
router.get('/server-stats', requirePlatformAdmin, async (req, res) => {
  try {
    // Process uptime
    const uptimeSec = process.uptime();
    const d = Math.floor(uptimeSec / 86400);
    const h = Math.floor((uptimeSec % 86400) / 3600);
    const m = Math.floor((uptimeSec % 3600) / 60);
    const parts = [];
    if (d > 0) parts.push(`${d}d`);
    if (h > 0) parts.push(`${h}h`);
    parts.push(`${m}m`);
    const uptime_human = parts.join(' ');

    // Memory
    const { heapUsed, heapTotal, rss } = process.memoryUsage();

    // CPU load averages
    const [load_1, load_5, load_15] = os.loadavg();

    // Disk - statfs on the server directory (same partition as backups)
    const diskStats = await statfs(path.resolve(__dirname, '..'));
    const disk_total = diskStats.blocks * diskStats.bsize;
    const disk_free = diskStats.bfree * diskStats.bsize;

    // Backup folder size - readdir + stat loop (no du CLI)
    let backup_size = 0;
    let backup_count = 0;
    try {
      const { readdir, stat } = await import('node:fs/promises');
      const entries = await readdir(BACKUPS_DIR);
      for (const f of entries) {
        const s = await stat(path.join(BACKUPS_DIR, f));
        if (s.isFile()) { backup_size += s.size; backup_count++; }
      }
    } catch {
      // BACKUPS_DIR may not exist yet - silently handle
    }

    // Docker detection - /.dockerenv file check only (no subprocess)
    let docker = null;
    try {
      const { access } = await import('node:fs/promises');
      await access('/.dockerenv');
      docker = { available: true, detection_method: 'dockerenv_file' };
    } catch {
      // Not in Docker - omit section
    }

    logger.info('admin.server-stats.read', ctx(req, {}));

    res.json({
      process: {
        uptime_seconds: uptimeSec,
        uptime_human,
        node_version: process.version,
        platform: os.platform(),
        arch: os.arch(),
      },
      memory: {
        heap_used_bytes: heapUsed,
        heap_total_bytes: heapTotal,
        rss_bytes: rss,
      },
      cpu: { load_1, load_5, load_15 },
      disk: {
        total_bytes: disk_total,
        free_bytes: disk_free,
        used_bytes: disk_total - disk_free,
      },
      backups: {
        folder_size_bytes: backup_size,
        file_count: backup_count,
      },
      docker,
    });
  } catch (err) {
    logger.error('admin.server-stats.error', ctx(req, { error: err.message }));
    res.status(500).json({ error: 'Failed to retrieve server stats' });
  }
});

// ─── Support Server ──────────────────────────────────────────────────────────

const SupportServerBody = z.object({
  support_server_id: z.string().min(1).optional(),
  support_server_invite: z.string().url().or(z.string().length(0)).optional().nullable(),
  patch_notes_channel_id: z.string().max(30).optional().nullable(),
  patch_notes_format: z.enum(['embed', 'plain']).optional(),
  patch_notes_ping: z.string().max(30).optional().nullable(),
  support_server_name: z.string().max(100).optional().nullable(),
  support_server_committee_role_id: z.string().optional().nullable(),
  support_server_admin_role_id: z.string().optional().nullable(),
  support_server_president_role_id: z.string().optional().nullable(),
  support_server_scrim_roles_channel_id: z.string().optional().nullable(),
  support_server_scrims_channel_id: z.string().optional().nullable(),
});

const GameDiscordRoleBody = z.object({
  discord_role_id: z.string().optional().nullable(),
});

const UniSupportRoleBody = z.object({
  support_server_role_id: z.string().optional().nullable(),
});

/**
 * GET /api/admin/support-server
 * Returns current support server configuration from platform_config.
 */
router.get('/support-server', requirePlatformAdmin, async (req, res) => {
  try {
    const [configRes, unisRes] = await Promise.all([
      req.db.query(
        `SELECT key, value FROM platform_config
         WHERE key IN (
           'support_server_id',
           'support_server_invite',
           'support_server_name',
           'support_server_committee_role_id',
           'support_server_admin_role_id',
           'support_server_president_role_id',
           'support_server_scrim_roles_channel_id',
           'support_server_scrims_channel_id',
           'patch_notes_channel_id',
           'patch_notes_format',
           'patch_notes_ping'
         )`
      ),
      req.db.query(
        `SELECT u.uni_id, u.uni_name, u.url_slug, u.logo_url, u.support_server_role_id,
                upc.accent_color
         FROM university u
         LEFT JOIN universitypageconfig upc ON upc.uni_id = u.uni_id
         WHERE u.is_hidden = FALSE OR u.is_hidden IS NULL
         ORDER BY u.uni_name ASC`
      ),
    ]);

    // Games query uses migration-134 column - degrade gracefully if not yet applied
    let gamesRows = [];
    try {
      const gamesRes = await req.db.query(
        `SELECT game_id, game_name, image_url, discord_role_id
         FROM game ORDER BY game_name ASC`
      );
      gamesRows = gamesRes.rows;
    } catch {
      // Migration 134 not yet applied - return games without discord_role_id
      try {
        const gamesRes = await req.db.query(
          `SELECT game_id, game_name, image_url, NULL::text AS discord_role_id
           FROM game ORDER BY game_name ASC`
        );
        gamesRows = gamesRes.rows;
      } catch { /* ignore */ }
    }

    const config = {};
    for (const row of configRes.rows) config[row.key] = row.value;

    res.json({
      support_server_id: config['support_server_id'] || null,
      support_server_invite: config['support_server_invite'] || null,
      support_server_name: config['support_server_name'] || null,
      support_server_committee_role_id: config['support_server_committee_role_id'] || null,
      support_server_admin_role_id: config['support_server_admin_role_id'] || null,
      support_server_president_role_id: config['support_server_president_role_id'] || null,
      support_server_scrim_roles_channel_id: config['support_server_scrim_roles_channel_id'] || null,
      support_server_scrims_channel_id: config['support_server_scrims_channel_id'] || null,
      patch_notes_channel_id: config['patch_notes_channel_id'] || null,
      patch_notes_format: config['patch_notes_format'] || 'embed',
      patch_notes_ping: config['patch_notes_ping'] || 'everyone',
      universities: unisRes.rows,
      games: gamesRows,
    });
  } catch (err) {
    logger.error('admin.support-server.get_failed', ctx(req, { error: err.message }));
    res.status(500).json({ error: 'Failed to load support server config' });
  }
});

/**
 * PUT /api/admin/support-server
 * Update support server configuration keys.
 */
router.put('/support-server', requirePlatformAdmin, validate(SupportServerBody), async (req, res) => {
  const keys = [
    'support_server_id',
    'support_server_invite',
    'support_server_name',
    'support_server_committee_role_id',
    'support_server_admin_role_id',
    'support_server_president_role_id',
    'support_server_scrim_roles_channel_id',
    'support_server_scrims_channel_id',
    'patch_notes_channel_id',
    'patch_notes_format',
    'patch_notes_ping',
  ];

  try {
    for (const key of keys) {
      if (req.body[key] !== undefined) {
        const val = req.body[key] === '' ? null : req.body[key];
        if (val === null) {
          await req.db.query('DELETE FROM platform_config WHERE key = $1', [key]);
        } else {
          await req.db.query(
            `INSERT INTO platform_config (key, value) VALUES ($1, $2)
             ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
            [key, val]
          );
        }
      }
    }

    // Invalidate bot config cache if bot is running
    try {
      const bot = req.app.get('discordBot');
      bot?.getFeature?.('supportServerSync')?.invalidateConfig?.();
    } catch {
      // Bot may not be running - non-fatal
    }

    await createAuditLog(req.db, { adminUserId: req.session.userId, actionType: 'support_server_config_updated', actionDetails: { fields: Object.keys(req.body) } });
    logger.info('admin.support-server.updated', ctx(req, {}));
    res.json({ ok: true });
  } catch (err) {
    logger.error('admin.support-server.update_failed', ctx(req, { error: err.message }));
    res.status(500).json({ error: 'Failed to update support server config' });
  }
});

/**
 * PUT /api/admin/support-server/university/:uni_id/role
 * Set the support server Discord role ID for a specific university.
 */
router.put(
  '/support-server/university/:uni_id/role',
  requirePlatformAdmin,
  validate(UniIdParams, 'params'),
  validate(UniSupportRoleBody),
  async (req, res) => {
    const { uni_id } = req.params;
    const { support_server_role_id } = req.body;
    try {
      await req.db.query(
        `UPDATE university SET support_server_role_id = $1 WHERE uni_id = $2`,
        [support_server_role_id || null, uni_id]
      );
      await createAuditLog(req.db, { adminUserId: req.session.userId, actionType: 'university_support_role_updated', targetUniId: Number(uni_id), actionDetails: { support_server_role_id } });
      res.json({ ok: true });
    } catch (err) {
      logger.error('admin.support-server.uni-role-update_failed', ctx(req, { error: err.message }));
      res.status(500).json({ error: 'Failed to update university support server role' });
    }
  }
);

/**
 * POST /api/admin/support-server/university/:uni_id/create-role
 * Auto-create a Discord role in the support server for a university,
 * using their page builder accent colour if available.
 */
router.post(
  '/support-server/university/:uni_id/create-role',
  requirePlatformAdmin,
  validate(UniIdParams, 'params'),
  async (req, res) => {
    const { uni_id } = req.params;
    try {
      const uniRes = await req.db.query(
        `SELECT u.uni_name, upc.accent_color
         FROM university u
         LEFT JOIN universitypageconfig upc ON upc.uni_id = u.uni_id
         WHERE u.uni_id = $1`,
        [uni_id]
      );
      if (!uniRes.rows.length) return res.status(404).json({ error: 'University not found' });
      const { uni_name, accent_color } = uniRes.rows[0];

      const bot = req.app.locals.discordBot;
      const sync = bot?.getFeature?.('supportServerSync');
      if (!sync) return res.status(503).json({ error: 'Discord bot is not available' });

      const roleId = await sync.createUniversityRole(parseInt(uni_id), uni_name, accent_color);
      if (!roleId) return res.status(502).json({ error: 'Failed to create Discord role - check bot permissions and support server config' });

      await createAuditLog(req.db, { adminUserId: req.session.userId, actionType: 'university_support_role_created', targetUniId: Number(uni_id), actionDetails: { role_id: roleId } });
      logger.info('admin.support-server.role-created', ctx(req, { uni_id, role_id: roleId }));
      res.json({ role_id: roleId });
    } catch (err) {
      logger.error('admin.support-server.create-role_failed', ctx(req, { error: err.message }));
      res.status(500).json({ error: 'Failed to create university Discord role' });
    }
  }
);

/**
 * PUT /api/admin/support-server/game/:game_id/role
 * Set the Discord ping role ID for a specific game (used in the scrim roles channel).
 */
router.put(
  '/support-server/game/:game_id/role',
  requirePlatformAdmin,
  validate(GameIdParams, 'params'),
  validate(GameDiscordRoleBody),
  async (req, res) => {
    const { game_id } = req.params;
    const { discord_role_id } = req.body;
    try {
      await req.db.query(
        `UPDATE game SET discord_role_id = $1 WHERE game_id = $2`,
        [discord_role_id || null, game_id]
      );
      await createAuditLog(req.db, { adminUserId: req.session.userId, actionType: 'game_discord_role_updated', actionDetails: { game_id, discord_role_id } });
      res.json({ ok: true });
    } catch (err) {
      logger.error('admin.support-server.game-role-update_failed', ctx(req, { error: err.message }));
      res.status(500).json({ error: 'Failed to update game Discord role' });
    }
  }
);

/**
 * POST /api/admin/support-server/games/create-all-roles
 * Auto-create a Discord role in the support server for every game that lacks one.
 */
router.post('/support-server/games/create-all-roles', requirePlatformAdmin, async (req, res) => {
  const bot = req.app.locals.discordBot;
  if (!bot) return res.status(503).json({ error: 'Discord bot is not available' });

  try {
    const cfgRes = await req.db.query(
      `SELECT value FROM platform_config WHERE key = 'support_server_id'`
    );
    const supportServerId = cfgRes.rows[0]?.value;
    if (!supportServerId) return res.status(400).json({ error: 'support_server_id not configured' });

    const guild = await bot.client.guilds.fetch(supportServerId).catch(() => null);
    if (!guild) return res.status(502).json({ error: 'Support server not found - check bot permissions' });

    const gamesRes = await req.db.query(
      `SELECT game_id, game_name FROM game WHERE discord_role_id IS NULL ORDER BY game_name ASC`
    );

    const created = [];
    const failed = [];
    for (const game of gamesRes.rows) {
      try {
        const role = await guild.roles.create({
          name: game.game_name,
          reason: `Auto-created scrim ping role for game: ${game.game_name}`,
        });
        await req.db.query(
          `UPDATE game SET discord_role_id = $1 WHERE game_id = $2`,
          [role.id, game.game_id]
        );
        created.push({ game_id: game.game_id, game_name: game.game_name, role_id: role.id });
      } catch (err) {
        failed.push({ game_id: game.game_id, game_name: game.game_name, error: err.message });
      }
    }

    await createAuditLog(req.db, { adminUserId: req.session.userId, actionType: 'game_roles_bulk_created', actionDetails: { created: created.length, failed: failed.length } });
    logger.info('admin.support-server.game-roles-bulk-created', ctx(req, { created: created.length }));
    res.json({ ok: true, created, failed });
  } catch (err) {
    logger.error('admin.support-server.create-all-game-roles_failed', ctx(req, { error: err.message }));
    res.status(500).json({ error: 'Failed to create game roles' });
  }
});

/**
 * POST /api/admin/support-server/sync-all
 * Manually trigger a full role sync for all current support server members.
 */
router.post('/support-server/sync-all', requirePlatformAdmin, async (req, res) => {
  const sync = req.app.locals.discordBot?.getFeature?.('supportServerSync');
  if (!sync) return res.status(503).json({ error: 'Discord bot is not available' });

  try {
    const count = await sync.syncAllSupportServerMembers();
    await createAuditLog(req.db, { adminUserId: req.session.userId, actionType: 'support_server_sync_all', actionDetails: { members_synced: count } });
    logger.info('admin.support-server.sync-all', ctx(req, { members_synced: count }));
    res.json({ ok: true, members_synced: count });
  } catch (err) {
    logger.error('admin.support-server.sync-all_failed', ctx(req, { error: err.message }));
    res.status(500).json({ error: 'Failed to sync support server members' });
  }
});

/**
 * POST /api/admin/support-server/post-scrim-roles
 * Post (or refresh) the scrim ping roles message in the configured channel.
 */
router.post('/support-server/post-scrim-roles', requirePlatformAdmin, async (req, res) => {
  const scrimRoles = req.app.locals.discordBot?.getFeature?.('scrimRoles');
  if (!scrimRoles) return res.status(503).json({ error: 'Discord bot is not available' });

  try {
    const messageId = await scrimRoles.postOrRefreshRolesMessage(req.db);
    if (!messageId) return res.status(502).json({ error: 'Failed to post scrim roles message - check bot permissions and channel config' });
    await createAuditLog(req.db, { adminUserId: req.session.userId, actionType: 'scrim_roles_message_posted', actionDetails: { message_id: messageId } });
    logger.info('admin.support-server.post-scrim-roles', ctx(req, { message_id: messageId }));
    res.json({ ok: true, message_id: messageId });
  } catch (err) {
    logger.error('admin.support-server.post-scrim-roles_failed', ctx(req, { error: err.message }));
    res.status(500).json({ error: 'Failed to post scrim roles message' });
  }
});

// ─── Scrims Admin ─────────────────────────────────────────────────────────────

/**
 * GET /api/admin/scrims/matches
 * List all scrim/exhibition matches with result info.
 */
router.get('/scrims/matches', requirePlatformAdmin, async (req, res) => {
  try {
    const result = await req.db.query(
      `SELECT sm.match_id, sm.match_type, sm.status, sm.scheduled_at, sm.created_at,
              sm.best_of, sm.confirm_mode,
              sm.challenger_team_id, sm.challenged_team_id,
              t1.team_name AS challenger_name, t2.team_name AS challenged_name,
              u1.uni_name AS challenger_uni, u2.uni_name AS challenged_uni,
              g.game_name,
              sr.winner_team_id, sr.score, sr.result_status
       FROM scrim_match sm
       JOIN team t1 ON t1.team_id = sm.challenger_team_id
       JOIN team t2 ON t2.team_id = sm.challenged_team_id
       LEFT JOIN university u1 ON u1.uni_id = t1.uni_id
       LEFT JOIN university u2 ON u2.uni_id = t2.uni_id
       JOIN game g ON g.game_id = sm.game_id
       LEFT JOIN scrim_result sr ON sr.match_id = sm.match_id
       ORDER BY sm.created_at DESC
       LIMIT 500`
    );
    res.json({ matches: result.rows });
  } catch (err) {
    logger.error('admin.scrims.matches_failed', ctx(req, { error: err.message }));
    res.status(500).json({ error: 'Failed to fetch matches' });
  }
});

/**
 * PUT /api/admin/scrims/matches/:matchId/override
 * Override a match result - force-sets winner, score, and marks complete.
 */
router.put('/scrims/matches/:matchId/override', requirePlatformAdmin, async (req, res) => {
  const { matchId } = req.params;
  const { winner_team_id, score, notes } = req.body;

  try {
    ``
    const matchRes = await req.db.query(
      `SELECT match_id, challenger_team_id, challenged_team_id FROM scrim_match WHERE match_id = $1`,
      [matchId]
    );
    if (matchRes.rows.length === 0) {
      return res.status(404).json({ error: 'Match not found' });
    }
    const match = matchRes.rows[0];

    if (winner_team_id !== null && winner_team_id !== undefined) {
      const winnerId = Number(winner_team_id);
      if (winnerId !== match.challenger_team_id && winnerId !== match.challenged_team_id) {
        return res.status(400).json({ error: 'Winner must be one of the two teams' });
      }
    }

    // Replace any existing result record then insert the override
    await req.db.query(`DELETE FROM scrim_result WHERE match_id = $1`, [matchId]);
    await req.db.query(
      `INSERT INTO scrim_result (match_id, winner_team_id, score, notes, result_status, recorded_by)
       VALUES ($1, $2, $3, $4, 'confirmed', $5)`,
      [matchId, winner_team_id || null, score || null, notes || null, req.session.userId]
    );

    // Mark match completed
    await req.db.query(
      `UPDATE scrim_match SET status = 'completed' WHERE match_id = $1`,
      [matchId]
    );

    await createAuditLog(req.db, { adminUserId: req.session.userId, actionType: 'scrim_result_overridden', actionDetails: { matchId, winnerId: winner_team_id, score, notes } });
    res.json({ success: true });
  } catch (err) {
    logger.error('admin.scrims.override_failed', ctx(req, { matchId, error: err.message }));
    res.status(500).json({ error: 'Failed to override match result' });
  }
});

/**
 * GET /api/admin/scrims/disputes
 */
router.get('/scrims/disputes', requirePlatformAdmin, async (req, res) => {
  try {
    const result = await req.db.query(
      `SELECT sd.dispute_id, sd.match_id, sd.reason, sd.status,
              sd.resolved_at, sd.resolution_note, sd.created_at,
              u.username AS disputed_by_username, u.display_name AS disputed_by_name,
              ru.display_name AS resolved_by_name,
              t1.team_name AS challenger_name, t2.team_name AS challenged_name,
              g.game_name
       FROM scrim_dispute sd
       JOIN "User" u ON u.user_id = sd.disputed_by
       LEFT JOIN "User" ru ON ru.user_id = sd.resolved_by
       JOIN scrim_match sm ON sm.match_id = sd.match_id
       JOIN team t1 ON t1.team_id = sm.challenger_team_id
       JOIN team t2 ON t2.team_id = sm.challenged_team_id
       JOIN game g ON g.game_id = sm.game_id
       ORDER BY sd.created_at DESC`
    );
    res.json({ disputes: result.rows });
  } catch (err) {
    logger.error('admin.scrims.disputes_failed', ctx(req, { error: err.message }));
    res.status(500).json({ error: 'Failed to fetch disputes' });
  }
});

/**
 * PUT /api/admin/scrims/disputes/:disputeId/resolve
 */
router.put('/scrims/disputes/:disputeId/resolve', requirePlatformAdmin, async (req, res) => {
  const { disputeId } = req.params;
  const { resolution_note } = req.body;
  try {
    const result = await req.db.query(
      `UPDATE scrim_dispute
       SET status = 'resolved', resolved_by = $1, resolved_at = NOW(), resolution_note = $2
       WHERE dispute_id = $3 AND status = 'open'
       RETURNING dispute_id`,
      [req.session.userId, resolution_note || null, disputeId]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Dispute not found or already resolved' });
    }
    logger.info('admin.scrim.dispute.resolved', ctx(req, { disputeId, resolvedBy: req.session.userId }));
    res.json({ success: true });
  } catch (err) {
    logger.error('admin.scrims.dispute_resolve_failed', ctx(req, { disputeId, error: err.message }));
    res.status(500).json({ error: 'Failed to resolve dispute' });
  }
});

// ─── Student Reverification ───────────────────────────────────────────────────

/**
 * GET /api/admin/universities/:uni_id/reverification
 * Get current reverification campaign status for a university.
 */
router.get('/universities/:uni_id/reverification', validate(UniIdParams, 'params'), async (req, res) => {
  const { uni_id } = req.params;

  try {
    const result = await req.db.query(
      `SELECT
         COUNT(*) FILTER (WHERE needs_reverification = TRUE) AS pending_count,
         COUNT(*) FILTER (WHERE needs_reverification = FALSE AND is_alumni = FALSE) AS verified_count,
         COUNT(*) FILTER (WHERE is_alumni = TRUE) AS alumni_count,
         COUNT(*) AS total_count
       FROM "User"
       WHERE uni_id = $1 OR secondary_uni_id = $1`,
      [uni_id]
    );

    res.json({ stats: result.rows[0] });
  } catch (error) {
    logger.error('admin.reverification.stats_failed', ctx(req, { uniId: uni_id, error: error?.message }));
    res.status(500).json({ error: 'Failed to fetch reverification stats' });
  }
});

/**
 * POST /api/admin/universities/:uni_id/reverification/start
 * Start a reverification campaign - flags all non-alumni students.
 */
router.post('/universities/:uni_id/reverification/start', validate(UniIdParams, 'params'), async (req, res) => {
  const { uni_id } = req.params;

  try {
    const uniCheck = await req.db.query('SELECT uni_name FROM university WHERE uni_id = $1', [uni_id]);
    if (uniCheck.rows.length === 0) return res.status(404).json({ error: 'University not found' });

    const updateResult = await req.db.query(
      `UPDATE "User"
       SET needs_reverification = TRUE
       WHERE (uni_id = $1 OR secondary_uni_id = $1)
         AND is_alumni = FALSE
         AND needs_reverification = FALSE
       RETURNING user_id`,
      [uni_id]
    );

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'reverification_campaign_started',
      targetUniId: parseInt(uni_id),
      actionDetails: {
        uni_name: uniCheck.rows[0].uni_name,
        flagged_count: updateResult.rowCount,
      },
      ipAddress: getClientIp(req)
    });

    logger.info('admin.reverification.started', ctx(req, {
      event: 'admin.reverification.started',
      uniId: uni_id,
      flaggedCount: updateResult.rowCount,
    }));

    res.json({ success: true, flagged_count: updateResult.rowCount });
  } catch (error) {
    logger.error('admin.reverification.start_failed', ctx(req, { uniId: uni_id, error: error?.message }));
    res.status(500).json({ error: 'Failed to start reverification campaign' });
  }
});

/**
 * POST /api/admin/universities/:uni_id/reverification/convert
 * Convert all users who still need reverification to alumni.
 */
router.post('/universities/:uni_id/reverification/convert', validate(UniIdParams, 'params'), async (req, res) => {
  const { uni_id } = req.params;

  try {
    const uniCheck = await req.db.query('SELECT uni_name FROM university WHERE uni_id = $1', [uni_id]);
    if (uniCheck.rows.length === 0) return res.status(404).json({ error: 'University not found' });

    const updateResult = await req.db.query(
      `UPDATE "User"
       SET is_alumni = TRUE, needs_reverification = FALSE
       WHERE (uni_id = $1 OR secondary_uni_id = $1)
         AND needs_reverification = TRUE
       RETURNING user_id`,
      [uni_id]
    );

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'reverification_campaign_converted',
      targetUniId: parseInt(uni_id),
      actionDetails: {
        uni_name: uniCheck.rows[0].uni_name,
        converted_count: updateResult.rowCount,
      },
      ipAddress: getClientIp(req)
    });

    logger.info('admin.reverification.converted', ctx(req, {
      event: 'admin.reverification.converted',
      uniId: uni_id,
      convertedCount: updateResult.rowCount,
    }));

    res.json({ success: true, converted_count: updateResult.rowCount });
  } catch (error) {
    logger.error('admin.reverification.convert_failed', ctx(req, { uniId: uni_id, error: error?.message }));
    res.status(500).json({ error: 'Failed to convert users to alumni' });
  }
});

/**
 * POST /api/admin/universities/:uni_id/reverification/clear
 * Cancel the current reverification campaign (clears all pending flags).
 */
router.post('/universities/:uni_id/reverification/clear', validate(UniIdParams, 'params'), async (req, res) => {
  const { uni_id } = req.params;

  try {
    const updateResult = await req.db.query(
      `UPDATE "User"
       SET needs_reverification = FALSE
       WHERE (uni_id = $1 OR secondary_uni_id = $1)
         AND needs_reverification = TRUE
       RETURNING user_id`,
      [uni_id]
    );

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'reverification_campaign_cleared',
      targetUniId: parseInt(uni_id),
      actionDetails: { cleared_count: updateResult.rowCount },
      ipAddress: getClientIp(req)
    });

    res.json({ success: true, cleared_count: updateResult.rowCount });
  } catch (error) {
    logger.error('admin.reverification.clear_failed', ctx(req, { uniId: uni_id, error: error?.message }));
    res.status(500).json({ error: 'Failed to clear reverification campaign' });
  }
});

// ─── Platform-wide Reverification (all universities) ──────────────────────────

router.get('/reverification/all', async (req, res) => {
  try {
    const result = await req.db.query(
      `SELECT
         COUNT(*) FILTER (WHERE needs_reverification = TRUE) AS pending_count,
         COUNT(*) FILTER (WHERE needs_reverification = FALSE AND is_alumni = FALSE) AS verified_count,
         COUNT(*) FILTER (WHERE is_alumni = TRUE) AS alumni_count,
         COUNT(*) AS total_count
       FROM "User"
       WHERE uni_id IS NOT NULL`
    );
    res.json({ stats: result.rows[0] });
  } catch (error) {
    logger.error('admin.reverification.all_stats_failed', ctx(req, { error: error?.message }));
    res.status(500).json({ error: 'Failed to fetch platform-wide reverification stats' });
  }
});

router.post('/reverification/all/start', async (req, res) => {
  try {
    const updateResult = await req.db.query(
      `UPDATE "User"
       SET needs_reverification = TRUE
       WHERE uni_id IS NOT NULL
         AND is_alumni = FALSE
         AND needs_reverification = FALSE
       RETURNING user_id`
    );

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'reverification_campaign_started',
      actionDetails: { scope: 'platform_wide', flagged_count: updateResult.rowCount },
      ipAddress: getClientIp(req)
    });

    logger.info('admin.reverification.all_started', ctx(req, { event: 'admin.reverification.all_started', flaggedCount: updateResult.rowCount }));
    res.json({ success: true, flagged_count: updateResult.rowCount });
  } catch (error) {
    logger.error('admin.reverification.all_start_failed', ctx(req, { error: error?.message }));
    res.status(500).json({ error: 'Failed to start platform-wide reverification campaign' });
  }
});

router.post('/reverification/all/convert', async (req, res) => {
  try {
    const updateResult = await req.db.query(
      `UPDATE "User"
       SET is_alumni = TRUE, needs_reverification = FALSE
       WHERE needs_reverification = TRUE
       RETURNING user_id`
    );

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'reverification_campaign_converted',
      actionDetails: { scope: 'platform_wide', converted_count: updateResult.rowCount },
      ipAddress: getClientIp(req)
    });

    logger.info('admin.reverification.all_converted', ctx(req, { event: 'admin.reverification.all_converted', convertedCount: updateResult.rowCount }));
    res.json({ success: true, converted_count: updateResult.rowCount });
  } catch (error) {
    logger.error('admin.reverification.all_convert_failed', ctx(req, { error: error?.message }));
    res.status(500).json({ error: 'Failed to convert platform-wide users to alumni' });
  }
});

router.post('/reverification/all/clear', async (req, res) => {
  try {
    const updateResult = await req.db.query(
      `UPDATE "User"
       SET needs_reverification = FALSE
       WHERE needs_reverification = TRUE
       RETURNING user_id`
    );

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'reverification_campaign_cleared',
      actionDetails: { scope: 'platform_wide', cleared_count: updateResult.rowCount },
      ipAddress: getClientIp(req)
    });

    res.json({ success: true, cleared_count: updateResult.rowCount });
  } catch (error) {
    logger.error('admin.reverification.all_clear_failed', ctx(req, { error: error?.message }));
    res.status(500).json({ error: 'Failed to clear platform-wide reverification campaign' });
  }
});

// ─── Changelog ───────────────────────────────────────────────────────────────

/**
 * GET /api/admin/changelog
 * List all changelog entries (admin view, includes publisher info).
 */
router.get('/changelog', async (req, res) => {
  try {
    const result = await req.db.query(
      `SELECT c.changelog_id, c.version, c.title, c.content, c.created_at,
              u.username AS published_by_username
       FROM platform_changelog c
       LEFT JOIN "User" u ON u.user_id = c.published_by
       ORDER BY c.created_at DESC`,
    );
    res.json({ entries: result.rows });
  } catch (error) {
    logger.error('admin.changelog.list_failed', ctx(req, { error: error?.message }));
    res.status(500).json({ error: 'Failed to fetch changelog' });
  }
});

/**
 * POST /api/admin/changelog
 * Publish a new changelog entry and notify all active users.
 */
router.post('/changelog', validate(ChangelogBody), async (req, res) => {
  const { version, title, content } = req.body;
  try {
    const insertResult = await req.db.query(
      `INSERT INTO platform_changelog (version, title, content, published_by)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [version, title, content, req.adminUser.userId],
    );
    const entry = insertResult.rows[0];

    // Notify every active user with a direct link to this version's entry
    await req.db.query(
      `INSERT INTO notification (user_id, notification_type, title, body, link_url)
       SELECT user_id,
              'platform_update',
              $1,
              $2,
              $3
       FROM "User"
       WHERE is_deleted = FALSE`,
      [`Platform Update ${version}`, title, `/about?tab=changelog&v=${encodeURIComponent(version)}`],
    );

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'changelog_published',
      actionDetails: { version, title, changelog_id: entry.changelog_id },
      ipAddress: getClientIp(req),
    });

    // Fire-and-forget: post patch notes embed to configured Discord channel
    (async () => {
      try {
        const [chanCfg, fmtCfg, pingSetting] = await Promise.all([
          req.db.query(`SELECT value FROM platform_config WHERE key = 'patch_notes_channel_id'`),
          req.db.query(`SELECT value FROM platform_config WHERE key = 'patch_notes_format'`),
          req.db.query(`SELECT value FROM platform_config WHERE key = 'patch_notes_ping'`),
        ]);
        const channelId = chanCfg.rows[0]?.value;
        if (!channelId) return;

        const discordClient = req.app.locals.discordBot?.client;
        if (!discordClient) return;

        const channel = await discordClient.channels.fetch(channelId).catch(() => null);
        if (!channel?.isTextBased()) return;

        const platformUrl = process.env.PLATFORM_URL || 'https://esportsunihub.com';
        const changelogUrl = `${platformUrl}/about?tab=changelog&v=${encodeURIComponent(version)}`;
        const useEmbed = (fmtCfg.rows[0]?.value || 'embed') !== 'plain';
        const pingValue = pingSetting.rows[0]?.value || 'everyone';
        // 'everyone' → @everyone, 'none' → no ping, anything else is a role ID
        const pingStr = pingValue === 'everyone' ? '@everyone'
          : pingValue === 'none' ? ''
          : `<@&${pingValue}>`;

        if (useEmbed) {
          // Parse Markdown content into embed fields (one per ### heading)
          const fields = [];
          let preamble = '';
          let current = null;
          for (const line of content.split('\n')) {
            const h = line.match(/^#{1,3}\s+(.+)/);
            if (h) {
              if (current) fields.push(current);
              current = { name: h[1].trim(), lines: [] };
            } else if (current) {
              if (line.trim()) current.lines.push(line);
            } else if (line.trim()) {
              preamble += line + '\n';
            }
          }
          if (current) fields.push(current);

          await channel.send({
            content: pingStr || undefined,
            embeds: [{
              title: `${version}: ${title}`,
              url: changelogUrl,
              color: 0x6366f1,
              description: preamble.trim() || undefined,
              fields: fields.map(f => ({
                name: f.name,
                value: f.lines.join('\n').slice(0, 1024) || '\u200b',
                inline: false,
              })),
              footer: { text: "Sneaky's Esports Uni Hub · Platform Update" },
              timestamp: new Date().toISOString(),
            }],
          });
        } else {
          // Plain formatted message
          const body = content.slice(0, 1900);
          await channel.send(`${pingStr ? pingStr + '\n' : ''}**Platform Update ${version}: ${title}**\n${changelogUrl}\n\n${body}`);
        }
      } catch (err) {
        logger.error('admin.changelog.discord_notify_failed', ctx(req, { error: err.message }));
      }
    })();

    res.status(201).json({ entry });
  } catch (error) {
    logger.error('admin.changelog.create_failed', ctx(req, { error: error?.message }));
    res.status(500).json({ error: 'Failed to publish changelog entry' });
  }
});

/**
 * PUT /api/admin/changelog/:changelog_id
 * Update an existing changelog entry (version, title, content).
 */
router.put('/changelog/:changelog_id', validate(ChangelogIdParams, 'params'), validate(ChangelogBody), async (req, res) => {
  const { changelog_id } = req.params;
  const { version, title, content } = req.body;
  try {
    const result = await req.db.query(
      `UPDATE platform_changelog SET version = $1, title = $2, content = $3
       WHERE changelog_id = $4
       RETURNING changelog_id, version, title, content, created_at`,
      [version, title, content, changelog_id],
    );
    if (result.rowCount === 0) return res.status(404).json({ error: 'Entry not found' });

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'changelog_updated',
      actionDetails: { changelog_id: Number(changelog_id), version, title },
      ipAddress: getClientIp(req),
    });

    res.json({ entry: result.rows[0] });
  } catch (error) {
    logger.error('admin.changelog.update_failed', ctx(req, { error: error?.message }));
    res.status(500).json({ error: 'Failed to update changelog entry' });
  }
});

/**
 * DELETE /api/admin/changelog/:changelog_id
 */
router.delete('/changelog/:changelog_id', validate(ChangelogIdParams, 'params'), async (req, res) => {
  const { changelog_id } = req.params;
  try {
    const result = await req.db.query(
      `DELETE FROM platform_changelog WHERE changelog_id = $1 RETURNING version`,
      [changelog_id],
    );
    if (result.rowCount === 0) return res.status(404).json({ error: 'Entry not found' });

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'changelog_deleted',
      actionDetails: { changelog_id: Number(changelog_id), version: result.rows[0].version },
      ipAddress: getClientIp(req),
    });

    res.json({ success: true });
  } catch (error) {
    logger.error('admin.changelog.delete_failed', ctx(req, { error: error?.message }));
    res.status(500).json({ error: 'Failed to delete changelog entry' });
  }
});

export default router;
