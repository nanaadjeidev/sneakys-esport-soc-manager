/**
 * Committee Meetings Routes
 *
 * Full meeting lifecycle: create recurring series, invite members,
 * track attendance (manual + Discord voice auto-detect), markdown notes,
 * post notes to Discord, calendar export.
 *
 * Permissions:
 *   - View (list, detail, notes, attendance): any active committee member
 *   - Manage (create/edit/start/end/delete/reminders/post-notes): manage_meetings
 */

import express from 'express';
import { z } from 'zod';
import {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  HeadingLevel, AlignmentType, WidthType, BorderStyle, ShadingType,
  Header, Footer, PageNumber, NumberFormat,
} from 'docx';
import { validate } from '../../middleware/validate.js';
import { hasPermission } from '../../middleware/permissions.js';
import logger from '../../utils/logger.js';
import { ctx } from '../../utils/logContext.js';

const router = express.Router({ mergeParams: true });

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function assertCommitteeMember(db, userId, uniId) {
  const r = await db.query(
    `SELECT EXISTS (
       SELECT 1 FROM usercommitteerole ucr
       JOIN committeerole cr ON ucr.role_id = cr.role_id
       WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE
     ) as is_member`,
    [userId, uniId]
  );
  return r.rows[0].is_member;
}

async function assertManageMeetings(db, userId, uniId) {
  return hasPermission(db, userId, uniId, 'manage_meetings');
}

// Pad date to ICS format: 20260320T140000Z
function toICSDate(d) {
  const dt = new Date(d);
  return dt.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

// Strip markdown to plain text (basic)
function stripMarkdown(md) {
  if (!md) return '';
  return md
    .replace(/#{1,6}\s+/g, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/\[(.+?)\]\(.+?\)/g, '$1')
    .replace(/`+/g, '')
    .replace(/\n/g, ' ')
    .trim();
}

// Generate ICS content for a single meeting
function buildICS(meeting) {
  const start = toICSDate(meeting.scheduled_at);
  const endDate = meeting.ended_at
    ? new Date(meeting.ended_at)
    : new Date(new Date(meeting.scheduled_at).getTime() + 60 * 60 * 1000);
  const end = toICSDate(endDate);
  const uid = `meeting-${meeting.meeting_id}-${meeting.uni_id}@esports`;
  const desc = stripMarkdown(meeting.notes);

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Esports Society Manager//Meeting//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `SUMMARY:${meeting.title}`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    desc ? `DESCRIPTION:${desc.substring(0, 500)}` : '',
    meeting.voice_channel_id ? `LOCATION:${meeting.voice_channel_id}` : '',
    `STATUS:${meeting.status === 'cancelled' ? 'CANCELLED' : 'CONFIRMED'}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].filter(Boolean).join('\r\n');
}

// Parse a markdown string into docx Paragraph objects.
// Handles: # headings, **bold**, *italic*, - bullets, blank lines.
function markdownToDocxParagraphs(md) {
  if (!md) return [new Paragraph({ text: 'No notes recorded.', style: 'Normal' })];

  const paragraphs = [];

  for (const rawLine of md.split('\n')) {
    const line = rawLine.trimEnd();

    // Heading levels
    const headingMatch = line.match(/^(#{1,3})\s+(.*)/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      const headingMap = { 1: HeadingLevel.HEADING_1, 2: HeadingLevel.HEADING_2, 3: HeadingLevel.HEADING_3 };
      paragraphs.push(new Paragraph({ text, heading: headingMap[level] }));
      continue;
    }

    // Bullet list item
    const bulletMatch = line.match(/^[-*]\s+(.*)/);
    if (bulletMatch) {
      paragraphs.push(new Paragraph({
        bullet: { level: 0 },
        children: parseInlineRuns(bulletMatch[1]),
      }));
      continue;
    }

    // Blank line → spacer paragraph
    if (line.trim() === '') {
      paragraphs.push(new Paragraph({ text: '' }));
      continue;
    }

    // Normal paragraph with inline formatting
    paragraphs.push(new Paragraph({ children: parseInlineRuns(line) }));
  }

  return paragraphs;
}

// Parse **bold**, *italic*, and plain text into TextRun objects.
function parseInlineRuns(text) {
  const runs = [];
  const pattern = /(\*\*(.+?)\*\*|\*(.+?)\*)/g;
  let lastIndex = 0;
  let match;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      runs.push(new TextRun({ text: text.slice(lastIndex, match.index) }));
    }
    if (match[0].startsWith('**')) {
      runs.push(new TextRun({ text: match[2], bold: true }));
    } else {
      runs.push(new TextRun({ text: match[3], italics: true }));
    }
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    runs.push(new TextRun({ text: text.slice(lastIndex) }));
  }

  return runs.length > 0 ? runs : [new TextRun({ text })];
}

// Build a well-formatted meeting minutes .docx buffer.
async function buildMinutesDocx(meeting, invitees, uniName) {
  const date = new Date(meeting.scheduled_at);
  const formattedDate = date.toLocaleDateString('en-GB', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  const formattedTime = date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const duration = meeting.ended_at
    ? Math.round((new Date(meeting.ended_at) - date) / 60000)
    : null;

  const present   = invitees.filter(i => i.attendance === 'present').map(i => i.display_name || i.username);
  const apologies = invitees.filter(i => i.attendance === 'apology').map(i => i.display_name || i.username);
  const absent    = invitees.filter(i => i.attendance === 'absent').map(i => i.display_name || i.username);
  const manual    = meeting.manual_attendees || [];

  const allPresent = [...present, ...manual];

  const ACCENT  = '1F3A5F';
  const LIGHT   = 'EEF2F7';
  const BORDER_NONE = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };

  function sectionHeader(text) {
    return new Paragraph({
      children: [new TextRun({ text: text.toUpperCase(), bold: true, size: 20, color: 'FFFFFF', font: 'Calibri' })],
      shading: { type: ShadingType.SOLID, color: ACCENT },
      spacing: { before: 200, after: 0 },
      indent: { left: 120, right: 120 },
    });
  }

  function metaRow(label, value) {
    return new TableRow({
      children: [
        new TableCell({
          width: { size: 25, type: WidthType.PERCENTAGE },
          shading: { type: ShadingType.SOLID, color: LIGHT },
          borders: { top: BORDER_NONE, bottom: BORDER_NONE, left: BORDER_NONE, right: BORDER_NONE },
          children: [new Paragraph({
            children: [new TextRun({ text: label, bold: true, size: 20, font: 'Calibri', color: '1F3A5F' })],
            indent: { left: 80 },
            spacing: { before: 60, after: 60 },
          })],
        }),
        new TableCell({
          width: { size: 75, type: WidthType.PERCENTAGE },
          borders: { top: BORDER_NONE, bottom: BORDER_NONE, left: BORDER_NONE, right: BORDER_NONE },
          children: [new Paragraph({
            children: [new TextRun({ text: value || '—', size: 20, font: 'Calibri' })],
            indent: { left: 80 },
            spacing: { before: 60, after: 60 },
          })],
        }),
      ],
    });
  }

  function attendeeList(names) {
    if (names.length === 0) return [new Paragraph({
      children: [new TextRun({ text: 'None', size: 20, font: 'Calibri', italics: true, color: '71717A' })],
      indent: { left: 120 },
      spacing: { before: 40, after: 40 },
    })];
    return names.map(name => new Paragraph({
      bullet: { level: 0 },
      children: [new TextRun({ text: name, size: 20, font: 'Calibri' })],
      spacing: { before: 30, after: 30 },
    }));
  }

  const notesParagraphs = markdownToDocxParagraphs(meeting.notes);
  const styledNotes = notesParagraphs.map(p => {
    if (p.options) {
      if (!p.options.spacing) p.options.spacing = {};
      p.options.spacing.before = (p.options.spacing.before || 0) + 40;
      p.options.spacing.after  = (p.options.spacing.after  || 0) + 40;
      if (!p.options.indent) p.options.indent = {};
      p.options.indent.left = 120;
    }
    return p;
  });

  const doc = new Document({
    creator: 'Esports Society Manager',
    title: `${meeting.title} — Meeting Minutes`,
    description: `Official meeting minutes for ${uniName}`,
    styles: {
      paragraphStyles: [
        {
          id: 'Normal',
          name: 'Normal',
          run: { font: 'Calibri', size: 22 },
        },
      ],
    },
    sections: [{
      headers: {
        default: new Header({
          children: [
            new Paragraph({
              children: [
                new TextRun({ text: uniName, bold: true, font: 'Calibri', size: 20, color: ACCENT }),
                new TextRun({ text: '  |  Meeting Minutes', font: 'Calibri', size: 20, color: '71717A' }),
              ],
              border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: ACCENT } },
              spacing: { after: 100 },
            }),
          ],
        }),
      },
      footers: {
        default: new Footer({
          children: [
            new Paragraph({
              children: [
                new TextRun({ text: `Generated ${new Date().toLocaleDateString('en-GB', { dateStyle: 'long' })}  ·  Page `, font: 'Calibri', size: 18, color: '71717A' }),
                new TextRun({ children: [PageNumber.CURRENT], font: 'Calibri', size: 18, color: '71717A' }),
                new TextRun({ text: ' of ', font: 'Calibri', size: 18, color: '71717A' }),
                new TextRun({ children: [PageNumber.TOTAL_PAGES], font: 'Calibri', size: 18, color: '71717A' }),
              ],
              alignment: AlignmentType.RIGHT,
              border: { top: { style: BorderStyle.SINGLE, size: 4, color: 'D4D4D8' } },
              spacing: { before: 60 },
            }),
          ],
        }),
      },
      properties: { page: { pageNumbers: { start: 1, formatType: NumberFormat.DECIMAL } } },
      children: [
        // Title block
        new Paragraph({
          children: [new TextRun({ text: meeting.title, bold: true, size: 48, font: 'Calibri', color: ACCENT })],
          spacing: { before: 200, after: 80 },
        }),
        new Paragraph({
          children: [new TextRun({ text: 'Meeting Minutes', size: 28, font: 'Calibri', color: '71717A' })],
          spacing: { after: 40 },
        }),
        new Paragraph({
          children: [new TextRun({ text: `${formattedDate} at ${formattedTime}`, size: 22, font: 'Calibri', color: '52525B' })],
          spacing: { after: 400 },
          border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: 'D4D4D8' } },
        }),

        // Meeting Details section
        sectionHeader('Meeting Details'),
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: { top: BORDER_NONE, bottom: BORDER_NONE, left: BORDER_NONE, right: BORDER_NONE, insideH: BORDER_NONE, insideV: BORDER_NONE },
          rows: [
            metaRow('Date', formattedDate),
            metaRow('Time', formattedTime),
            metaRow('Duration', duration ? `${duration} minutes` : 'Not recorded'),
            metaRow('Chaired by', meeting.creator_name || meeting.creator_username || 'Unknown'),
            metaRow('Status', meeting.status.charAt(0).toUpperCase() + meeting.status.slice(1)),
          ],
        }),

        // Attendance section
        sectionHeader('Attendance'),
        new Paragraph({
          children: [new TextRun({ text: 'Present', bold: true, size: 22, font: 'Calibri', color: '166534' })],
          spacing: { before: 160, after: 40 },
          indent: { left: 120 },
        }),
        ...attendeeList(allPresent),
        ...(apologies.length > 0 ? [
          new Paragraph({
            children: [new TextRun({ text: 'Apologies', bold: true, size: 22, font: 'Calibri', color: '92400E' })],
            spacing: { before: 160, after: 40 },
            indent: { left: 120 },
          }),
          ...attendeeList(apologies),
        ] : []),
        ...(absent.length > 0 ? [
          new Paragraph({
            children: [new TextRun({ text: 'Absent', bold: true, size: 22, font: 'Calibri', color: '991B1B' })],
            spacing: { before: 160, after: 40 },
            indent: { left: 120 },
          }),
          ...attendeeList(absent),
        ] : []),

        // Notes section
        sectionHeader('Notes'),
        ...styledNotes,

        // Sign-off
        new Paragraph({
          text: '',
          spacing: { before: 600 },
          border: { top: { style: BorderStyle.SINGLE, size: 4, color: 'D4D4D8' } },
        }),
        new Paragraph({
          children: [new TextRun({ text: 'Approved by: ____________________________', size: 20, font: 'Calibri', color: '52525B' })],
          spacing: { before: 200, after: 80 },
        }),
        new Paragraph({
          children: [new TextRun({ text: 'Date: ____________________________', size: 20, font: 'Calibri', color: '52525B' })],
        }),
      ],
    }],
  });

  return Packer.toBuffer(doc);
}

// ─── Schemas ─────────────────────────────────────────────────────────────────

const UniIdParam = z.object({ uni_id: z.coerce.number().int().positive() });
const UniAndIdParams = z.object({
  uni_id: z.coerce.number().int().positive(),
  id: z.coerce.number().int().positive(),
});

const MeetingBody = z.object({
  title: z.string().min(1).max(200),
  scheduled_at: z.string(),
  recurrence: z.enum(['once', 'weekly', 'biweekly', 'triweekly']).default('once'),
  voice_channel_id: z.string().max(30).optional().nullable(),
  notify_channel_id: z.string().max(30).optional().nullable(),
  invitee_user_ids: z.array(z.number().int().positive()).optional().default([]),
  manual_attendees: z.array(z.string().min(1).max(100)).optional().default([]),
  reminders: z.array(z.object({
    hours_before: z.number().positive(),
    label: z.string().max(50),
  })).optional().default([]),
});

const UpdateMeetingBody = z.object({
  title: z.string().min(1).max(200).optional(),
  scheduled_at: z.string().optional(),
  voice_channel_id: z.string().max(30).optional().nullable(),
  notify_channel_id: z.string().max(30).optional().nullable(),
  notes: z.string().optional().nullable(),
  manual_attendees: z.array(z.string().min(1).max(100)).optional(),
});

const AttendanceBody = z.object({
  attendance: z.enum(['pending', 'present', 'apology', 'absent']),
});

const RemindersBody = z.object({
  reminders: z.array(z.object({
    hours_before: z.number().positive(),
    label: z.string().max(50),
  })).min(1),
});

// ─── Routes ──────────────────────────────────────────────────────────────────

/**
 * GET /api/committee/:uni_id/meetings
 * List meetings (upcoming + past). Any committee member can view.
 */
router.get('/meetings', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  const { status = 'all', limit = 50, offset = 0 } = req.query;
  try {
    const isMember = await assertCommitteeMember(req.db, req.session.userId, uni_id);
    if (!isMember) return res.status(403).json({ error: 'Not a committee member' });

    let statusFilter = '';
    if (status === 'upcoming') {
      statusFilter = `AND m.status IN ('upcoming', 'in_progress')`;
    } else if (status === 'past') {
      statusFilter = `AND m.status IN ('completed', 'cancelled')`;
    }

    const result = await req.db.query(
      `SELECT
         m.*,
         u.display_name AS creator_name,
         u.username AS creator_username,
         ms.recurrence,
         COUNT(mi.invitee_id) AS invitee_count,
         COUNT(mi.invitee_id) FILTER (WHERE mi.attendance = 'present') AS present_count,
         COUNT(mi.invitee_id) FILTER (WHERE mi.attendance = 'apology') AS apology_count,
         COUNT(mi.invitee_id) FILTER (WHERE mi.attendance = 'absent') AS absent_count,
         COUNT(mi.invitee_id) FILTER (WHERE mi.attendance = 'pending') AS pending_count
       FROM meeting m
       LEFT JOIN "User" u ON u.user_id = m.created_by
       LEFT JOIN meeting_series ms ON ms.series_id = m.series_id
       LEFT JOIN meeting_invitee mi ON mi.meeting_id = m.meeting_id
       WHERE m.uni_id = $1 ${statusFilter}
       GROUP BY m.meeting_id, u.display_name, u.username, ms.recurrence
       ORDER BY m.scheduled_at DESC
       LIMIT $2 OFFSET $3`,
      [uni_id, parseInt(limit), parseInt(offset)]
    );

    const countResult = await req.db.query(
      `SELECT COUNT(*) as total FROM meeting m WHERE m.uni_id = $1 ${statusFilter}`,
      [uni_id]
    );

    res.json({ meetings: result.rows, total: parseInt(countResult.rows[0].total) });
  } catch (error) {
    logger.error('meetings.list_failed', ctx(req, { event: 'meetings.list_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch meetings' });
  }
});

/**
 * GET /api/committee/:uni_id/meetings/:id
 * Single meeting detail with invitees and reminders. Any committee member.
 */
router.get('/meetings/:id', validate(UniAndIdParams, 'params'), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, id } = req.params;
  try {
    const isMember = await assertCommitteeMember(req.db, req.session.userId, uni_id);
    if (!isMember) return res.status(403).json({ error: 'Not a committee member' });

    const meetingResult = await req.db.query(
      `SELECT m.*, u.display_name AS creator_name, u.username AS creator_username,
              ms.recurrence, ms.series_id AS series_id_ref
       FROM meeting m
       LEFT JOIN "User" u ON u.user_id = m.created_by
       LEFT JOIN meeting_series ms ON ms.series_id = m.series_id
       WHERE m.meeting_id = $1 AND m.uni_id = $2`,
      [id, uni_id]
    );
    if (meetingResult.rows.length === 0) return res.status(404).json({ error: 'Meeting not found' });

    const inviteesResult = await req.db.query(
      `SELECT mi.invitee_id, mi.user_id, mi.attendance, mi.updated_at,
              u.username, u.display_name, u.avatar_url
       FROM meeting_invitee mi
       JOIN "User" u ON u.user_id = mi.user_id
       WHERE mi.meeting_id = $1
       ORDER BY u.display_name`,
      [id]
    );

    const remindersResult = await req.db.query(
      `SELECT reminder_id, remind_at, offset_label, sent, sent_at
       FROM meeting_reminder
       WHERE meeting_id = $1
       ORDER BY remind_at`,
      [id]
    );

    res.json({
      meeting: meetingResult.rows[0],
      invitees: inviteesResult.rows,
      reminders: remindersResult.rows,
    });
  } catch (error) {
    logger.error('meetings.get_failed', ctx(req, { event: 'meetings.get_failed', uniId: uni_id, meetingId: id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch meeting' });
  }
});

/**
 * POST /api/committee/:uni_id/meetings
 * Create meeting + auto-generate recurring instances + invite members.
 * Requires manage_meetings.
 */
router.post('/meetings', validate(MeetingBody), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  const { title, scheduled_at, recurrence, voice_channel_id, notify_channel_id, invitee_user_ids, manual_attendees, reminders } = req.body;

  try {
    const canManage = await assertManageMeetings(req.db, req.session.userId, uni_id);
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    // Create series if recurrence != once
    let seriesId = null;
    const baseDate = new Date(scheduled_at);
    const dayOfWeek = baseDate.getDay();
    const timeOfDay = baseDate.toTimeString().slice(0, 8);

    if (recurrence !== 'once') {
      const seriesResult = await req.db.query(
        `INSERT INTO meeting_series (uni_id, title, recurrence, day_of_week, time_of_day, voice_channel_id, notify_channel_id, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING series_id`,
        [uni_id, title, recurrence, dayOfWeek, timeOfDay, voice_channel_id || null, notify_channel_id || null, req.session.userId]
      );
      seriesId = seriesResult.rows[0].series_id;
    }

    // Generate instance dates
    const weekIntervals = { once: 0, weekly: 1, biweekly: 2, triweekly: 3 };
    const instanceCounts = { once: 1, weekly: 52, biweekly: 26, triweekly: 18 };
    const interval = weekIntervals[recurrence];
    const count = instanceCounts[recurrence];

    const instanceDates = [];
    for (let i = 0; i < count; i++) {
      const d = new Date(baseDate);
      d.setDate(d.getDate() + i * interval * 7);
      instanceDates.push(d);
    }

    // Bulk insert meetings
    const insertedMeetings = [];
    for (const date of instanceDates) {
      const r = await req.db.query(
        `INSERT INTO meeting (series_id, uni_id, title, scheduled_at, voice_channel_id, notify_channel_id, manual_attendees, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [seriesId, uni_id, title, date.toISOString(), voice_channel_id || null, notify_channel_id || null, manual_attendees || [], req.session.userId]
      );
      insertedMeetings.push(r.rows[0]);
    }

    // Invite members to all instances
    if (invitee_user_ids.length > 0) {
      for (const meeting of insertedMeetings) {
        for (const userId of invitee_user_ids) {
          await req.db.query(
            `INSERT INTO meeting_invitee (meeting_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
            [meeting.meeting_id, userId]
          );
        }
      }

      // In-app notifications for the first (upcoming) meeting only
      const firstMeeting = insertedMeetings[0];
      for (const userId of invitee_user_ids) {
        await req.db.query(
          `INSERT INTO notification (user_id, uni_id, notification_type, title, body, link_url)
           VALUES ($1, $2, 'meeting_invite', $3, $4, '/committee')`,
          [userId, uni_id, `Meeting invite: ${title}`, `You've been invited to "${title}" on ${new Date(firstMeeting.scheduled_at).toLocaleDateString()}`]
        ).catch(() => {}); // non-fatal
      }

      // Fire-and-forget Discord DMs
      const botClient = req.app.locals.discordBot?.client;
      if (botClient) {
        const uniRow = await req.db.query('SELECT discord_guild_id FROM university WHERE uni_id = $1', [uni_id]);
        const guildId = uniRow.rows[0]?.discord_guild_id;
        if (guildId) {
          for (const userId of invitee_user_ids) {
            (async () => {
              try {
                const userRow = await req.db.query('SELECT discord_id FROM "User" WHERE user_id = $1', [userId]);
                const discordId = userRow.rows[0]?.discord_id;
                if (!discordId) return;
                const dmUser = await botClient.users.fetch(discordId).catch(() => null);
                if (!dmUser) return;
                await dmUser.send(`You've been invited to a meeting: **${title}**\nDate: ${new Date(firstMeeting.scheduled_at).toLocaleString()}`);
              } catch {
                // fire-and-forget - ignore DM failures
              }
            })();
          }
        }
      }
    }

    // Add reminders to all instances
    if (reminders.length > 0) {
      for (const meeting of insertedMeetings) {
        for (const r of reminders) {
          const remindAt = new Date(new Date(meeting.scheduled_at).getTime() - r.hours_before * 60 * 60 * 1000);
          await req.db.query(
            `INSERT INTO meeting_reminder (meeting_id, uni_id, remind_at, offset_label)
             VALUES ($1, $2, $3, $4)`,
            [meeting.meeting_id, uni_id, remindAt.toISOString(), r.label]
          );
        }
      }
    }

    logger.info('meetings.created', ctx(req, { event: 'meetings.created', uniId: uni_id, count: insertedMeetings.length, recurrence }));
    res.status(201).json({ success: true, meetings: insertedMeetings, series_id: seriesId });
  } catch (error) {
    logger.error('meetings.create_failed', ctx(req, { event: 'meetings.create_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to create meeting' });
  }
});

/**
 * PUT /api/committee/:uni_id/meetings/:id
 * Update meeting fields. Requires manage_meetings.
 */
router.put('/meetings/:id', validate(UniAndIdParams, 'params'), validate(UpdateMeetingBody), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, id } = req.params;
  const { title, scheduled_at, voice_channel_id, notify_channel_id, notes } = req.body;
  try {
    const canManage = await assertManageMeetings(req.db, req.session.userId, uni_id);
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    const check = await req.db.query('SELECT meeting_id FROM meeting WHERE meeting_id = $1 AND uni_id = $2', [id, uni_id]);
    if (check.rows.length === 0) return res.status(404).json({ error: 'Meeting not found' });

    const updates = [];
    const values = [];
    let p = 1;
    if (title !== undefined) { updates.push(`title = $${p++}`); values.push(title); }
    if (scheduled_at !== undefined) { updates.push(`scheduled_at = $${p++}`); values.push(scheduled_at); }
    if (voice_channel_id !== undefined) { updates.push(`voice_channel_id = $${p++}`); values.push(voice_channel_id); }
    if (notify_channel_id !== undefined) { updates.push(`notify_channel_id = $${p++}`); values.push(notify_channel_id); }
    if (notes !== undefined) { updates.push(`notes = $${p++}`); values.push(notes); }
    if (req.body.manual_attendees !== undefined) { updates.push(`manual_attendees = $${p++}`); values.push(req.body.manual_attendees); }
    if (updates.length === 0) return res.status(400).json({ error: 'No fields to update' });

    values.push(id);
    const result = await req.db.query(
      `UPDATE meeting SET ${updates.join(', ')} WHERE meeting_id = $${p} RETURNING *`,
      values
    );
    res.json({ success: true, meeting: result.rows[0] });
  } catch (error) {
    logger.error('meetings.update_failed', ctx(req, { event: 'meetings.update_failed', uniId: uni_id, meetingId: id, error: error.message }));
    res.status(500).json({ error: 'Failed to update meeting' });
  }
});

/**
 * DELETE /api/committee/:uni_id/meetings/:id
 * Cancel/delete a meeting. Requires manage_meetings.
 */
router.delete('/meetings/:id', validate(UniAndIdParams, 'params'), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, id } = req.params;
  try {
    const canManage = await assertManageMeetings(req.db, req.session.userId, uni_id);
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    const check = await req.db.query('SELECT meeting_id, status FROM meeting WHERE meeting_id = $1 AND uni_id = $2', [id, uni_id]);
    if (check.rows.length === 0) return res.status(404).json({ error: 'Meeting not found' });
    if (check.rows[0].status === 'in_progress') return res.status(400).json({ error: 'Cannot delete a meeting in progress. End it first.' });

    await req.db.query('DELETE FROM meeting WHERE meeting_id = $1', [id]);
    logger.info('meetings.deleted', ctx(req, { event: 'meetings.deleted', uniId: uni_id, meetingId: id }));
    res.json({ success: true });
  } catch (error) {
    logger.error('meetings.delete_failed', ctx(req, { event: 'meetings.delete_failed', uniId: uni_id, meetingId: id, error: error.message }));
    res.status(500).json({ error: 'Failed to delete meeting' });
  }
});

/**
 * POST /api/committee/:uni_id/meetings/:id/start
 * Transition meeting to in_progress. Requires manage_meetings.
 */
router.post('/meetings/:id/start', validate(UniAndIdParams, 'params'), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, id } = req.params;
  try {
    const canManage = await assertManageMeetings(req.db, req.session.userId, uni_id);
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    const check = await req.db.query('SELECT status FROM meeting WHERE meeting_id = $1 AND uni_id = $2', [id, uni_id]);
    if (check.rows.length === 0) return res.status(404).json({ error: 'Meeting not found' });
    if (check.rows[0].status !== 'upcoming') return res.status(400).json({ error: `Cannot start a meeting with status: ${check.rows[0].status}` });

    const result = await req.db.query(
      `UPDATE meeting SET status = 'in_progress' WHERE meeting_id = $1 RETURNING *`,
      [id]
    );
    logger.info('meetings.started', ctx(req, { event: 'meetings.started', uniId: uni_id, meetingId: id }));
    res.json({ success: true, meeting: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: 'Failed to start meeting' });
  }
});

/**
 * POST /api/committee/:uni_id/meetings/:id/end
 * Transition meeting to completed. Requires manage_meetings.
 */
router.post('/meetings/:id/end', validate(UniAndIdParams, 'params'), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, id } = req.params;
  try {
    const canManage = await assertManageMeetings(req.db, req.session.userId, uni_id);
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    const check = await req.db.query('SELECT status FROM meeting WHERE meeting_id = $1 AND uni_id = $2', [id, uni_id]);
    if (check.rows.length === 0) return res.status(404).json({ error: 'Meeting not found' });
    if (check.rows[0].status !== 'in_progress') return res.status(400).json({ error: 'Meeting is not in progress' });

    // Mark any pending invitees as absent automatically
    await req.db.query(
      `UPDATE meeting_invitee SET attendance = 'absent', updated_at = NOW()
       WHERE meeting_id = $1 AND attendance = 'pending'`,
      [id]
    );

    const result = await req.db.query(
      `UPDATE meeting SET status = 'completed', ended_at = NOW() WHERE meeting_id = $1 RETURNING *`,
      [id]
    );
    logger.info('meetings.ended', ctx(req, { event: 'meetings.ended', uniId: uni_id, meetingId: id }));
    res.json({ success: true, meeting: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: 'Failed to end meeting' });
  }
});

/**
 * PUT /api/committee/:uni_id/meetings/:id/invitees/:user_id
 * Set attendance for an invitee. Requires manage_meetings.
 */
router.put(
  '/meetings/:id/invitees/:user_id',
  validate(z.object({ uni_id: z.coerce.number().int().positive(), id: z.coerce.number().int().positive(), user_id: z.coerce.number().int().positive() }), 'params'),
  validate(AttendanceBody),
  async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
    const { uni_id, id, user_id } = req.params;
    const { attendance } = req.body;
    try {
      const canManage = await assertManageMeetings(req.db, req.session.userId, uni_id);
      if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

      const result = await req.db.query(
        `UPDATE meeting_invitee SET attendance = $1, updated_at = NOW()
         WHERE meeting_id = $2 AND user_id = $3
         RETURNING *`,
        [attendance, id, user_id]
      );
      if (result.rows.length === 0) return res.status(404).json({ error: 'Invitee not found' });
      res.json({ success: true, invitee: result.rows[0] });
    } catch (error) {
      res.status(500).json({ error: 'Failed to update attendance' });
    }
  }
);

/**
 * POST /api/committee/:uni_id/meetings/:id/reminders
 * Add reminder offsets to a meeting. Requires manage_meetings.
 */
router.post('/meetings/:id/reminders', validate(UniAndIdParams, 'params'), validate(RemindersBody), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, id } = req.params;
  const { reminders } = req.body;
  try {
    const canManage = await assertManageMeetings(req.db, req.session.userId, uni_id);
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    const meeting = await req.db.query('SELECT scheduled_at FROM meeting WHERE meeting_id = $1 AND uni_id = $2', [id, uni_id]);
    if (meeting.rows.length === 0) return res.status(404).json({ error: 'Meeting not found' });

    const scheduled = new Date(meeting.rows[0].scheduled_at);
    const inserted = [];
    for (const r of reminders) {
      const remindAt = new Date(scheduled.getTime() - r.hours_before * 60 * 60 * 1000);
      const row = await req.db.query(
        `INSERT INTO meeting_reminder (meeting_id, uni_id, remind_at, offset_label)
         VALUES ($1, $2, $3, $4) RETURNING *`,
        [id, uni_id, remindAt.toISOString(), r.label]
      );
      inserted.push(row.rows[0]);
    }
    res.status(201).json({ success: true, reminders: inserted });
  } catch (error) {
    res.status(500).json({ error: 'Failed to add reminders' });
  }
});

/**
 * POST /api/committee/:uni_id/meetings/:id/post-notes
 * Post meeting notes embed to the configured Discord channel. Requires manage_meetings.
 */
router.post('/meetings/:id/post-notes', validate(UniAndIdParams, 'params'), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, id } = req.params;
  try {
    const canManage = await assertManageMeetings(req.db, req.session.userId, uni_id);
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    const meeting = await req.db.query(
      'SELECT * FROM meeting WHERE meeting_id = $1 AND uni_id = $2',
      [id, uni_id]
    );
    if (meeting.rows.length === 0) return res.status(404).json({ error: 'Meeting not found' });

    const m = meeting.rows[0];
    if (!m.notify_channel_id) return res.status(400).json({ error: 'No notify channel configured for this meeting' });

    const botClient = req.app.locals.discordBot?.client;
    if (!botClient) return res.status(503).json({ error: 'Discord bot is not connected' });

    const uniRow = await req.db.query('SELECT committee_guild_id, discord_guild_id FROM university WHERE uni_id = $1', [uni_id]);
    const guildId = uniRow.rows[0]?.committee_guild_id || uniRow.rows[0]?.discord_guild_id;
    if (!guildId) return res.status(400).json({ error: 'No Discord guild configured' });

    const guild = botClient.guilds.cache.get(guildId);
    if (!guild) return res.status(400).json({ error: 'Bot cannot access the Discord server' });

    await guild.channels.fetch().catch(() => null);
    const channel = guild.channels.cache.get(m.notify_channel_id);
    if (!channel) return res.status(400).json({ error: 'Notification channel not found in Discord server' });

    const meetingDate = new Date(m.scheduled_at).toLocaleString('en-GB', {
      dateStyle: 'long', timeStyle: 'short'
    });
    const notesPreview = m.notes
      ? stripMarkdown(m.notes).substring(0, 200) + (m.notes.length > 200 ? '...' : '')
      : 'No notes recorded.';

    await channel.send({
      embeds: [{
        title: `Meeting Notes: ${m.title}`,
        description: notesPreview,
        color: 0x5865F2,
        fields: [{ name: 'Date', value: meetingDate, inline: true }],
        footer: { text: 'View full notes in the committee portal' },
        timestamp: new Date().toISOString(),
      }],
    });

    await req.db.query('UPDATE meeting SET notes_posted = TRUE WHERE meeting_id = $1', [id]);
    logger.info('meetings.notes_posted', ctx(req, { event: 'meetings.notes_posted', uniId: uni_id, meetingId: id }));
    res.json({ success: true });
  } catch (error) {
    logger.error('meetings.post_notes_failed', ctx(req, { event: 'meetings.post_notes_failed', uniId: uni_id, meetingId: id, error: error.message }));
    res.status(500).json({ error: 'Failed to post notes to Discord' });
  }
});

/**
 * PUT /api/committee/:uni_id/meeting-series/:id
 * Update series (and propagate title/channels to future upcoming instances). Requires manage_meetings.
 */
router.put('/meeting-series/:id', validate(z.object({ uni_id: z.coerce.number().int().positive(), id: z.coerce.number().int().positive() }), 'params'), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, id } = req.params;
  const { title, voice_channel_id, notify_channel_id } = req.body;
  try {
    const canManage = await assertManageMeetings(req.db, req.session.userId, uni_id);
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    const check = await req.db.query('SELECT series_id FROM meeting_series WHERE series_id = $1 AND uni_id = $2', [id, uni_id]);
    if (check.rows.length === 0) return res.status(404).json({ error: 'Series not found' });

    // Update series descriptor
    if (title) await req.db.query('UPDATE meeting_series SET title = $1 WHERE series_id = $2', [title, id]);
    if (voice_channel_id !== undefined) await req.db.query('UPDATE meeting_series SET voice_channel_id = $1 WHERE series_id = $2', [voice_channel_id, id]);
    if (notify_channel_id !== undefined) await req.db.query('UPDATE meeting_series SET notify_channel_id = $1 WHERE series_id = $2', [notify_channel_id, id]);

    // Propagate to future upcoming instances
    if (title) {
      await req.db.query(
        `UPDATE meeting SET title = $1 WHERE series_id = $2 AND status = 'upcoming'`,
        [title, id]
      );
    }
    if (voice_channel_id !== undefined) {
      await req.db.query(
        `UPDATE meeting SET voice_channel_id = $1 WHERE series_id = $2 AND status = 'upcoming'`,
        [voice_channel_id, id]
      );
    }
    if (notify_channel_id !== undefined) {
      await req.db.query(
        `UPDATE meeting SET notify_channel_id = $1 WHERE series_id = $2 AND status = 'upcoming'`,
        [notify_channel_id, id]
      );
    }

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update series' });
  }
});

/**
 * GET /api/committee/:uni_id/meetings/:id/calendar.ics
 * Download ICS file for a meeting. Any committee member.
 */
router.get('/meetings/:id/calendar.ics', validate(UniAndIdParams, 'params'), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, id } = req.params;
  try {
    const isMember = await assertCommitteeMember(req.db, req.session.userId, uni_id);
    if (!isMember) return res.status(403).json({ error: 'Not a committee member' });

    const result = await req.db.query('SELECT * FROM meeting WHERE meeting_id = $1 AND uni_id = $2', [id, uni_id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Meeting not found' });

    const ics = buildICS(result.rows[0]);
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="meeting-${id}.ics"`);
    res.send(ics);
  } catch (error) {
    res.status(500).json({ error: 'Failed to generate calendar file' });
  }
});

/**
 * GET /api/committee/:uni_id/meetings/:id/export.docx
 * Download formatted meeting minutes as a .docx file. Any committee member.
 */
router.get('/meetings/:id/export.docx', validate(UniAndIdParams, 'params'), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, id } = req.params;
  try {
    const isMember = await assertCommitteeMember(req.db, req.session.userId, uni_id);
    if (!isMember) return res.status(403).json({ error: 'Not a committee member' });

    const [meetingResult, inviteesResult, uniResult] = await Promise.all([
      req.db.query(
        `SELECT m.*, u.display_name AS creator_name, u.username AS creator_username
         FROM meeting m
         LEFT JOIN "User" u ON u.user_id = m.created_by
         WHERE m.meeting_id = $1 AND m.uni_id = $2`,
        [id, uni_id]
      ),
      req.db.query(
        `SELECT mi.attendance, u.username, u.display_name
         FROM meeting_invitee mi
         JOIN "User" u ON u.user_id = mi.user_id
         WHERE mi.meeting_id = $1
         ORDER BY u.display_name`,
        [id]
      ),
      req.db.query('SELECT uni_name FROM university WHERE uni_id = $1', [uni_id]),
    ]);

    if (meetingResult.rows.length === 0) return res.status(404).json({ error: 'Meeting not found' });

    const meeting = meetingResult.rows[0];
    const invitees = inviteesResult.rows;
    const uniName = uniResult.rows[0]?.uni_name || 'Esports Society';

    const buffer = await buildMinutesDocx(meeting, invitees, uniName);
    const safeTitle = meeting.title.replace(/[^a-z0-9]/gi, '-').toLowerCase();

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', `attachment; filename="minutes-${safeTitle}.docx"`);
    res.setHeader('Content-Length', buffer.length);
    res.send(buffer);
  } catch (error) {
    logger.error('meetings.export_docx_failed', ctx(req, { event: 'meetings.export_docx_failed', uniId: uni_id, meetingId: id, error: error.message }));
    res.status(500).json({ error: 'Failed to generate minutes document' });
  }
});

export default router;
