import { Resend } from 'resend';
import nodemailer from 'nodemailer';
import logger from './logger.js';

const PLATFORM_NAME = "Sneaky's Esports Uni Hub";
const PLATFORM_URL = process.env.PLATFORM_URL || 'https://sneakyunihub.com';
const SETTINGS_URL = `${PLATFORM_URL}/settings#email-notifications`;

/**
 * Strip HTML tags and decode common entities to produce a plain-text fallback.
 * Spam filters heavily penalise HTML-only emails - every send must include text/plain.
 */
function htmlToText(html) {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<\/div>/gi, '\n')
    .replace(/<\/h[1-6]>/gi, '\n\n')
    .replace(/<blockquote[^>]*>/gi, '\n  ')
    .replace(/<\/blockquote>/gi, '\n')
    .replace(/<li[^>]*>/gi, '  • ')
    .replace(/<\/li>/gi, '\n')
    .replace(/<a[^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/gi, '$2: $1')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&middot;/g, '·')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Standard email headers for all outbound mail.
 * List-Unsubscribe is required by Gmail/Yahoo for bulk senders (since Feb 2024).
 * Including it on every send keeps domain reputation clean even for transactional mail.
 */
function baseHeaders() {
  return {
    'List-Unsubscribe': `<${SETTINGS_URL}>`,
    'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
  };
}

/**
 * Generate a 6-digit verification code
 */
export function generateVerificationCode() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

/**
 * Get the display name for the from address.
 * SMTP: e.g. "Sneaky's Esports Uni Hub <no-reply@sneakyunihub.com>"
 */
function fromAddress() {
  const addr = process.env.SMTP_FROM || process.env.SMTP_USER || process.env.RESEND_FROM_EMAIL || 'no-reply@esportsunihub.com';
  // Only wrap if addr doesn't already contain a display name
  if (addr.includes('<')) return addr;
  return `${PLATFORM_NAME} <${addr}>`;
}

/**
 * Shared HTML template for verification emails
 */
function getEmailHTML(code, universityText) {
  return `
    <!DOCTYPE html>
    <html>
    <head>
      <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; margin: 0; padding: 0; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
        .header-brand { font-size: 13px; opacity: 0.85; margin: 0 0 6px; text-transform: uppercase; letter-spacing: 1px; }
        .header h1 { margin: 0; font-size: 26px; }
        .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px; }
        .code-container { background: white; border: 2px solid #667eea; padding: 20px; text-align: center; margin: 20px 0; border-radius: 5px; }
        .code { font-size: 36px; font-weight: bold; letter-spacing: 8px; color: #667eea; margin: 0; }
        .footer { text-align: center; margin-top: 20px; font-size: 12px; color: #666; }
        .footer a { color: #667eea; text-decoration: none; }
        p { margin: 15px 0; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <p class="header-brand">${PLATFORM_NAME}</p>
          <h1>Verify your email</h1>
        </div>
        <div class="content">
          <p>Welcome to the University Esports Platform${universityText}!</p>
          <p>Use the code below to verify your university email address:</p>
          <div class="code-container">
            <p class="code">${code}</p>
          </div>
          <p><strong>This code expires in 15 minutes.</strong></p>
          <p>If you didn't request this, you can safely ignore this email.</p>
          <p> -  The ${PLATFORM_NAME} Team</p>
        </div>
        <div class="footer">
          <p><a href="${SETTINGS_URL}">Manage email preferences</a> &middot; ${PLATFORM_NAME}</p>
        </div>
      </div>
    </body>
    </html>
  `;
}

function getEmailText(code, universityText) {
  return `Verify your email - ${PLATFORM_NAME}

Welcome to the University Esports Platform${universityText}!

Your verification code is:

  ${code}

This code expires in 15 minutes.

If you didn't request this, you can safely ignore this email.

 -  The ${PLATFORM_NAME} Team
${PLATFORM_URL}

Manage email preferences: ${SETTINGS_URL}`;
}

/**
 * Send verification email via SMTP
 */
async function sendViaSMTP(email, code, universityName) {
  const universityText = universityName ? ` at ${universityName}` : '';

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: parseInt(process.env.SMTP_PORT || '587'),
    secure: process.env.SMTP_PORT === '465',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  await transporter.sendMail({
    from: fromAddress(),
    to: email,
    subject: `Verify your email - ${PLATFORM_NAME}`,
    html: getEmailHTML(code, universityText),
    text: getEmailText(code, universityText),
    headers: baseHeaders(),
  });
  logger.info('email.verification.sent', { event: 'email.verification.sent', provider: 'smtp', to: email });
}

/**
 * Send verification email via Resend
 */
async function sendViaResend(email, code, universityName) {
  const universityText = universityName ? ` at ${universityName}` : '';
  const resend = new Resend(process.env.RESEND_API_KEY);
  const fromEmail = process.env.RESEND_FROM_EMAIL || 'no-reply@esportsunihub.com';
  const from = fromEmail.includes('<') ? fromEmail : `${PLATFORM_NAME} <${fromEmail}>`;

  const { data, error } = await resend.emails.send({
    from,
    to: email,
    subject: `Verify your email - ${PLATFORM_NAME}`,
    html: getEmailHTML(code, universityText),
    text: getEmailText(code, universityText),
    headers: baseHeaders(),
  });

  if (error) {
    throw new Error(`Failed to send email via Resend: ${error.message}`);
  }

  logger.info('email.verification.sent', { event: 'email.verification.sent', provider: 'resend', to: email, messageId: data?.id });
}

// Transactional notification helper

function notificationEmailHtml(title, bodyHtml) {
  return `<!DOCTYPE html>
<html>
<head>
<style>
  body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; margin: 0; padding: 0; }
  .container { max-width: 600px; margin: 0 auto; padding: 20px; }
  .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 24px 30px; border-radius: 10px 10px 0 0; }
  .header-brand { font-size: 12px; opacity: 0.8; margin: 0 0 4px; text-transform: uppercase; letter-spacing: 1px; }
  .header h1 { margin: 0; font-size: 20px; }
  .content { background: #f9f9f9; padding: 28px 30px; border-radius: 0 0 10px 10px; }
  .footer { text-align: center; margin-top: 20px; font-size: 12px; color: #666; }
  .footer a { color: #667eea; text-decoration: none; }
  p { margin: 12px 0; }
  .info-row { margin: 6px 0; }
</style>
</head>
<body>
  <div class="container">
    <div class="header">
      <p class="header-brand">${PLATFORM_NAME}</p>
      <h1>${title}</h1>
    </div>
    <div class="content">${bodyHtml}</div>
    <div class="footer">
      <p><a href="${SETTINGS_URL}">Manage email preferences</a> &middot; ${PLATFORM_NAME}</p>
    </div>
  </div>
</body>
</html>`;
}

/**
 * Low-level send: uses SMTP or Resend depending on env config.
 * Always attaches a plain-text alternative and List-Unsubscribe headers
 * to maximise deliverability.
 */
async function sendEmail(to, subject, html) {
  const text = htmlToText(html);
  const headers = baseHeaders();

  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || '587'),
      secure: process.env.SMTP_PORT === '465',
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
    await transporter.sendMail({ from: fromAddress(), to, subject, html, text, headers });
  } else if (process.env.RESEND_API_KEY) {
    const resend = new Resend(process.env.RESEND_API_KEY);
    const fromEmail = process.env.RESEND_FROM_EMAIL || 'no-reply@esportsunihub.com';
    const from = fromEmail.includes('<') ? fromEmail : `${PLATFORM_NAME} <${fromEmail}>`;
    const { error } = await resend.emails.send({ from, to, subject, html, text, headers });
    if (error) throw new Error(error.message);
  } else {
    throw new Error('No email service configured');
  }
}

/**
 * Fire-and-forget transactional email respecting user notification preferences.
 * @param {object} db
 * @param {number} userId - recipient user ID
 * @param {string} notificationKey - key in notification_preferences JSONB
 * @param {() => { subject: string; html: string }} buildFn - called only if sending
 */
export function sendEmailIfPreferred(db, userId, notificationKey, buildFn) {
  (async () => {
    try {
      const result = await db.query(
        `SELECT personal_email, notification_preferences FROM "User" WHERE user_id = $1`,
        [userId]
      );
      const row = result.rows[0];
      if (!row?.personal_email) return;
      const prefs = row.notification_preferences || {};
      if (prefs[notificationKey] === false) return;
      const { subject, html } = buildFn();
      await sendEmail(row.personal_email, subject, html);
    } catch (err) {
      logger.error('email.notification.send_failed', {
        event: 'email.notification.send_failed',
        notificationKey,
        userId,
        error: err.message,
      });
    }
  })();
}

// Email builder functions

export function buildTrialSignupConfirmationEmail({ gameName, uniName, trialDate, signupDeadline, signupStatus }) {
  const isWaitlist = signupStatus === 'waitlist';
  const statusLabel = isWaitlist ? 'Waitlisted' : 'Confirmed';
  const title = `Trial Signup ${statusLabel}: ${gameName}`;
  const subject = `Trial signup ${isWaitlist ? 'waitlisted' : 'confirmed'}: ${gameName}`;
  const html = notificationEmailHtml(title, `
    <p>Your trial signup for <strong>${gameName}</strong> at <strong>${uniName}</strong> has been received.</p>
    <p class="info-row">Status: <strong>${isWaitlist ? 'Waitlisted' : 'Confirmed'}</strong>${isWaitlist ? ' - you will be notified if a spot opens up' : ''}</p>
    ${trialDate ? `<p class="info-row">Trial date: <strong>${trialDate}</strong></p>` : ''}
    ${signupDeadline ? `<p class="info-row">Signup deadline: <strong>${signupDeadline}</strong></p>` : ''}
    <p>${isWaitlist ? 'Keep an eye on your notifications - the committee will contact you if your place is confirmed.' : 'Good luck! The committee will be in touch with further details closer to the date.'}</p>
    <p><a href="${PLATFORM_URL}/dashboard" style="color:#667eea">View your dashboard</a> to manage your trial signups.</p>
  `);
  return { subject, html };
}

export function buildWelfareAssignedEmail({ ticketRef, assigneeName, submitterName, category }) {
  const title = `Welfare Ticket ${ticketRef} Assigned to You`;
  const subject = `Welfare ticket ${ticketRef} assigned to you`;
  const html = notificationEmailHtml(title, `
    <p>Hi ${assigneeName},</p>
    <p>Welfare ticket <strong>${ticketRef}</strong> has been assigned to you on the committee portal.</p>
    ${submitterName ? `<p class="info-row">Submitted by: <strong>${submitterName}</strong></p>` : ''}
    ${category ? `<p class="info-row">Category: <strong>${category}</strong></p>` : ''}
    <p>Please <a href="${PLATFORM_URL}/committee" style="color:#667eea">log in to the committee portal</a> to review and action this ticket promptly.</p>
  `);
  return { subject, html };
}

export function buildCommitteeRoleEmail({ recipientName, roleName, uniName, assignedByName }) {
  const title = `You Have Been Added to the Committee`;
  const subject = `You have been given the ${roleName} role at ${uniName}`;
  const html = notificationEmailHtml(title, `
    <p>Hi ${recipientName},</p>
    <p>You have been assigned the <strong>${roleName}</strong> role on the committee for <strong>${uniName}</strong>.</p>
    ${assignedByName ? `<p class="info-row">Assigned by: <strong>${assignedByName}</strong></p>` : ''}
    <p><a href="${PLATFORM_URL}/committee" style="color:#667eea">Log in to the committee portal</a> to get started.</p>
    <p>If you believe this was assigned in error, please contact your university's society president.</p>
  `);
  return { subject, html };
}

export function buildScrimChallengeEmail({ matchType, challengerName, challengedTeamName, gameName, scheduledAt }) {
  const typeLabel = matchType === 'exhibition' ? 'exhibition match' : 'scrim';
  const title = `${matchType === 'exhibition' ? 'Exhibition Match' : 'Scrim'} Challenge from ${challengerName}`;
  const subject = `${challengerName} has challenged your team to a ${typeLabel}`;
  const dateStr = scheduledAt
    ? new Date(scheduledAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : null;
  const html = notificationEmailHtml(title, `
    <p><strong>${challengerName}</strong> has sent${challengedTeamName ? ` <strong>${challengedTeamName}</strong>` : ' your team'} a ${typeLabel} challenge${gameName ? ` in <strong>${gameName}</strong>` : ''}.</p>
    ${dateStr ? `<p class="info-row">Proposed date and time: <strong>${dateStr}</strong></p>` : ''}
    <p>Your response is needed before the match can be scheduled.</p>
    <p><a href="${PLATFORM_URL}/scrims" style="color:#667eea">Log in to accept or decline</a></p>
  `);
  return { subject, html };
}

export function buildScrimResultEmail({ matchType, opponentName, gameName, scoreSummary, isWin, matchUrl }) {
  const resultLabel = isWin === null ? 'Draw' : isWin ? 'Win' : 'Loss';
  const title = `${matchType === 'exhibition' ? 'Exhibition Match' : 'Scrim'} Result: ${resultLabel}`;
  const subject = `${matchType === 'exhibition' ? 'Exhibition match' : 'Scrim'} result: ${resultLabel} vs ${opponentName}`;
  const html = notificationEmailHtml(title, `
    <p>Your ${matchType === 'exhibition' ? 'exhibition match' : 'scrim'} result against <strong>${opponentName}</strong> has been confirmed.</p>
    ${gameName ? `<p class="info-row">Game: <strong>${gameName}</strong></p>` : ''}
    <p class="info-row">Result: <strong>${resultLabel}</strong>${scoreSummary ? ` (${scoreSummary})` : ''}</p>
    ${matchUrl ? `<p><a href="${matchUrl}" style="color:#667eea">View full match details</a></p>` : `<p><a href="${PLATFORM_URL}/scrims" style="color:#667eea">View on the scrims board</a></p>`}
  `);
  return { subject, html };
}

export function buildReportReceivedEmail({ reportType, status, resolutionNote }) {
  const statusCapital = status.charAt(0).toUpperCase() + status.slice(1);
  const title = `Your Report Has Been ${statusCapital}`;
  const subject = `Your report has been ${status}`;
  const html = notificationEmailHtml(title, `
    <p>An admin has reviewed the ${reportType} report you submitted and marked it as <strong>${statusCapital}</strong>.</p>
    ${resolutionNote ? `
    <p>Admin note:</p>
    <blockquote style="border-left:3px solid #667eea;margin:12px 0;padding:8px 16px;background:#f0f0f8;color:#333">${resolutionNote}</blockquote>
    ` : ''}
    <p>Thank you for helping keep the platform safe.</p>
  `);
  return { subject, html };
}

export function buildTeamInviteEmail({ teamName, gameName, inviterName, uniName }) {
  const title = `You Have Been Invited to Join ${teamName}`;
  const subject = `Team invitation: ${teamName} (${gameName})`;
  const html = notificationEmailHtml(title, `
    <p>You have been invited to join <strong>${teamName}</strong>${gameName ? ` (${gameName})` : ''}${uniName ? ` at <strong>${uniName}</strong>` : ''}.</p>
    ${inviterName ? `<p class="info-row">Invited by: <strong>${inviterName}</strong></p>` : ''}
    <p><a href="${PLATFORM_URL}/dashboard" style="color:#667eea">Log in to accept or decline this invitation</a></p>
  `);
  return { subject, html };
}

export function buildEventRsvpEmail({ eventTitle, rsvpStatus, eventDate, location, uniName, uniSlug }) {
  const dateStr = eventDate
    ? new Date(eventDate).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    : null;
  const timeStr = eventDate
    ? new Date(eventDate).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
    : null;
  const statusLabel = rsvpStatus === 'going' ? 'Going' : 'Tentative';
  const title = `RSVP Confirmed: ${eventTitle}`;
  const subject = `RSVP confirmed: ${eventTitle}`;
  const eventUrl = uniSlug ? `${PLATFORM_URL}/university/${uniSlug}/events` : `${PLATFORM_URL}/dashboard`;
  const html = notificationEmailHtml(title, `
    <p>Your RSVP for <strong>${eventTitle}</strong>${uniName ? ` at <strong>${uniName}</strong>` : ''} has been saved as <strong>${statusLabel}</strong>.</p>
    ${dateStr ? `<p class="info-row">Date: <strong>${dateStr}</strong>${timeStr ? ` at ${timeStr}` : ''}</p>` : ''}
    ${location ? `<p class="info-row">Location: <strong>${location}</strong></p>` : ''}
    <p><a href="${eventUrl}" style="color:#667eea">View the event page</a> to update or remove your RSVP.</p>
  `);
  return { subject, html };
}

export function buildEventReminderEmail({ eventTitle, eventDate, location, offsetLabel, uniSlug }) {
  const dateStr = eventDate
    ? new Date(eventDate).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : null;
  const title = `${offsetLabel || 'Upcoming'}: ${eventTitle}`;
  const subject = `Reminder: ${eventTitle}`;
  const eventUrl = uniSlug ? `${PLATFORM_URL}/university/${uniSlug}/events` : `${PLATFORM_URL}/dashboard`;
  const html = notificationEmailHtml(title, `
    <p>This is a reminder that <strong>${eventTitle}</strong> is coming up${offsetLabel ? ` (${offsetLabel.toLowerCase()})` : ''}.</p>
    ${dateStr ? `<p class="info-row">Date and time: <strong>${dateStr}</strong></p>` : ''}
    ${location ? `<p class="info-row">Location: <strong>${location}</strong></p>` : ''}
    <p><a href="${eventUrl}" style="color:#667eea">View event details</a></p>
  `);
  return { subject, html };
}

export function buildEventBlastEmail({ eventTitle, coordinatorMessage, eventDate, location, uniSlug }) {
  const dateStr = eventDate
    ? new Date(eventDate).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    : null;
  const title = `Update: ${eventTitle}`;
  const subject = `Update for ${eventTitle}`;
  const eventUrl = uniSlug ? `${PLATFORM_URL}/university/${uniSlug}/events` : `${PLATFORM_URL}/dashboard`;
  const html = notificationEmailHtml(title, `
    <p>An update has been sent to attendees of <strong>${eventTitle}</strong>:</p>
    <blockquote style="border-left:3px solid #667eea;margin:12px 0;padding:8px 16px;background:#f0f0f8;color:#333">
      ${coordinatorMessage}
    </blockquote>
    ${dateStr ? `<p class="info-row">Date: <strong>${dateStr}</strong></p>` : ''}
    ${location ? `<p class="info-row">Location: <strong>${location}</strong></p>` : ''}
    <p><a href="${eventUrl}" style="color:#667eea">View event details</a></p>
  `);
  return { subject, html };
}

/**
 * Send verification code email
 * Automatically uses SMTP if configured, otherwise falls back to Resend
 */
export async function sendVerificationEmail(email, code, universityName = null) {
  try {
    if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
      await sendViaSMTP(email, code, universityName);
    } else if (process.env.RESEND_API_KEY) {
      await sendViaResend(email, code, universityName);
    } else {
      throw new Error('No email service configured. Please set up SMTP or Resend in .env');
    }
    return true;
  } catch (error) {
    logger.error('email.verification.send_failed', { event: 'email.verification.send_failed', error: error.message });
    throw new Error('Failed to send verification email');
  }
}

/**
 * Direct send for administrative alerts (bypasses notification preferences)
 */
export async function sendAdminEmail(to, subject, html) {
  return sendEmail(to, subject, html);
}

/**
 * Build backup failure notification email
 */
export function buildBackupFailureEmail({ username, errorMessage, backupId }) {
  const title = 'Automated Database Backup Failed';
  const subject = `Automated database backup failed`;
  const html = notificationEmailHtml(title, `
    <p>Hi ${username},</p>
    <p>The scheduled automated database backup has failed.</p>
    ${backupId ? `<p class="info-row">Backup ID: <strong>${backupId}</strong></p>` : ''}
    <p class="info-row">Error: <strong>${errorMessage || 'Unknown error'}</strong></p>
    <p>Please check the server logs and consider running a manual backup from the
    <a href="${PLATFORM_URL}/admin/backups" style="color:#667eea">admin backup panel</a>.</p>
  `);
  return { subject, html };
}
