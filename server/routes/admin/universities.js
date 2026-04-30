/**
 * Admin Universities Routes
 * University CRUD, domain management, email domain configuration
 * Mounted via server/routes/admin/index.js
 */

import express from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { createAuditLog } from '../../middleware/adminAuth.js';
import logger from '../../utils/logger.js';
import { ctx } from '../../utils/logContext.js';
import { sendError } from '../../utils/errorResponse.js';
import {
  isAcademicEmailDomain,
  normalizeEmailDomains,
  parseEmailDomainsInput,
} from '../../utils/universityEmailDomains.js';

const router = express.Router();

// --- Helpers ---

// Helper function to get client IP address
function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  return forwarded ? forwarded.split(',')[0].trim() : req.ip;
}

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

// --- Schemas ---

const UniIdParams = z.object({ uni_id: z.coerce.number().int().positive() });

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
         JOIN CommitteeRole ON ucr.role_id = CommitteeRole.role_id
         WHERE CommitteeRole.uni_id = University.uni_id AND ucr.is_active = TRUE) as committee_count
      FROM University
      ORDER BY uni_name ASC
    `);

    res.json({ universities: result.rows });
  } catch (error) {
    logger.error('admin.universities.fetch_failed', ctx(req, { event: 'admin.universities.fetch_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to fetch universities');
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
    sendError(res, 500, 'Failed to add university');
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
    sendError(res, 500, 'Failed to update university');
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
    sendError(res, 500, 'Failed to delete university');
  }
});

export default router;
