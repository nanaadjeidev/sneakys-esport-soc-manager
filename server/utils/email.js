import { Resend } from 'resend';
import nodemailer from 'nodemailer';

/**
 * Generate a 6-digit verification code
 */
export function generateVerificationCode() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

/**
 * Get the email HTML template
 */
function getEmailHTML(code, universityText) {
  return `
    <!DOCTYPE html>
    <html>
    <head>
      <style>
        body {
          font-family: Arial, sans-serif;
          line-height: 1.6;
          color: #333;
          margin: 0;
          padding: 0;
        }
        .container {
          max-width: 600px;
          margin: 0 auto;
          padding: 20px;
        }
        .header {
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white;
          padding: 30px;
          text-align: center;
          border-radius: 10px 10px 0 0;
        }
        .header h1 {
          margin: 0;
          font-size: 28px;
        }
        .content {
          background: #f9f9f9;
          padding: 30px;
          border-radius: 0 0 10px 10px;
        }
        .code-container {
          background: white;
          border: 2px solid #667eea;
          padding: 20px;
          text-align: center;
          margin: 20px 0;
          border-radius: 5px;
        }
        .code {
          font-size: 36px;
          font-weight: bold;
          letter-spacing: 8px;
          color: #667eea;
          margin: 0;
        }
        .footer {
          text-align: center;
          margin-top: 20px;
          font-size: 12px;
          color: #666;
        }
        p {
          margin: 15px 0;
        }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>Email Verification</h1>
        </div>
        <div class="content">
          <p>Welcome to the University Esports Platform${universityText}!</p>

          <p>To complete your registration, please use the following verification code:</p>

          <div class="code-container">
            <p class="code">${code}</p>
          </div>

          <p><strong>This code will expire in 15 minutes.</strong></p>

          <p>If you didn't request this code, please ignore this email.</p>

          <p>Best regards,<br>The Esports Uni Hub</p>
        </div>
        <div class="footer">
          <p>This is an automated email. Please do not reply.</p>
        </div>
      </div>
    </body>
    </html>
  `;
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

  const mailOptions = {
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: email,
    subject: 'Verify Your University Email',
    html: getEmailHTML(code, universityText),
  };

  await transporter.sendMail(mailOptions);
  console.log(`Verification email sent via SMTP to ${email}`);
}

/**
 * Send verification email via Resend
 */
async function sendViaResend(email, code, universityName) {
  const universityText = universityName ? ` at ${universityName}` : '';
  const resend = new Resend(process.env.RESEND_API_KEY);
  const fromEmail = process.env.RESEND_FROM_EMAIL || 'no-reply@esportsunihub.com';

  const { data, error } = await resend.emails.send({
    from: fromEmail,
    to: email,
    subject: 'Verify Your University Email',
    html: getEmailHTML(code, universityText),
  });

  if (error) {
    throw new Error(`Failed to send email via Resend: ${error.message}`);
  }

  console.log(`Verification email sent via Resend to ${email}, ID: ${data?.id}`);
}

// ─── Transactional notification helper ───────────────────────────────────────

function notificationEmailHtml(subject, bodyHtml) {
  return `<!DOCTYPE html>
<html>
<head>
<style>
  body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; margin: 0; padding: 0; }
  .container { max-width: 600px; margin: 0 auto; padding: 20px; }
  .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 24px 30px; border-radius: 10px 10px 0 0; }
  .header h1 { margin: 0; font-size: 22px; }
  .content { background: #f9f9f9; padding: 28px 30px; border-radius: 0 0 10px 10px; }
  .footer { text-align: center; margin-top: 20px; font-size: 12px; color: #666; }
  p { margin: 12px 0; }
</style>
</head>
<body>
  <div class="container">
    <div class="header"><h1>${subject}</h1></div>
    <div class="content">${bodyHtml}</div>
    <div class="footer"><p>This is an automated message from Esports Uni Hub. Please do not reply.</p></div>
  </div>
</body>
</html>`;
}

/**
 * Low-level send: uses SMTP or Resend depending on env config.
 */
async function sendEmail(to, subject, html) {
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || '587'),
      secure: process.env.SMTP_PORT === '465',
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
    await transporter.sendMail({ from: process.env.SMTP_FROM || process.env.SMTP_USER, to, subject, html });
  } else if (process.env.RESEND_API_KEY) {
    const resend = new Resend(process.env.RESEND_API_KEY);
    const from = process.env.RESEND_FROM_EMAIL || 'no-reply@esportsunihub.com';
    const { error } = await resend.emails.send({ from, to, subject, html });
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
      console.error(`[email] Failed to send ${notificationKey} to user ${userId}:`, err.message);
    }
  })();
}

// ─── Email builder functions ───────────────────────────────────────────────

export function buildTrialSignupConfirmationEmail({ gameName, uniName, trialDate }) {
  const subject = `Trial signup confirmed - ${gameName}`;
  const html = notificationEmailHtml(subject, `
    <p>Your trial signup for <strong>${gameName}</strong> at <strong>${uniName}</strong> has been confirmed.</p>
    ${trialDate ? `<p>Trial date: <strong>${trialDate}</strong></p>` : ''}
    <p>Good luck! The committee will be in touch with further details.</p>
  `);
  return { subject, html };
}

export function buildWelfareAssignedEmail({ ticketRef, assigneeName }) {
  const subject = `Welfare ticket ${ticketRef} assigned to you`;
  const html = notificationEmailHtml(subject, `
    <p>Hi ${assigneeName},</p>
    <p>Welfare ticket <strong>${ticketRef}</strong> has been assigned to you.</p>
    <p>Please log in to the committee portal to review and action this ticket promptly.</p>
  `);
  return { subject, html };
}

export function buildScrimResultEmail({ matchType, opponentName, scoreSummary, isWin }) {
  const resultLabel = isWin === null ? 'Draw' : isWin ? 'Win' : 'Loss';
  const subject = `${matchType === 'exhibition' ? 'Exhibition match' : 'Scrim'} result: ${resultLabel}`;
  const html = notificationEmailHtml(subject, `
    <p>Your ${matchType === 'exhibition' ? 'exhibition match' : 'scrim'} result against <strong>${opponentName}</strong> has been confirmed.</p>
    <p>Result: <strong>${resultLabel}</strong>${scoreSummary ? ` (${scoreSummary})` : ''}.</p>
  `);
  return { subject, html };
}

export function buildReportReceivedEmail({ reportType, status }) {
  const subject = `Your report has been ${status}`;
  const html = notificationEmailHtml(subject, `
    <p>An admin has reviewed the ${reportType} report you submitted and marked it as <strong>${status}</strong>.</p>
    <p>Thank you for helping keep the platform safe.</p>
  `);
  return { subject, html };
}

export function buildTeamInviteEmail({ teamName, gameName }) {
  const subject = `You have been invited to join ${teamName}`;
  const html = notificationEmailHtml(subject, `
    <p>You have been invited to join <strong>${teamName}</strong> (${gameName}).</p>
    <p>Log in to the platform to accept or decline this invitation.</p>
  `);
  return { subject, html };
}

/**
 * Send verification code email
 * Automatically uses SMTP if configured, otherwise falls back to Resend
 * @param {string} email - Recipient email address
 * @param {string} code - 6-digit verification code
 * @param {string} universityName - Name of the university (optional)
 */
export async function sendVerificationEmail(email, code, universityName = null) {
  try {
    // Prefer SMTP if configured
    if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
      await sendViaSMTP(email, code, universityName);
    }
    // Fall back to Resend
    else if (process.env.RESEND_API_KEY) {
      await sendViaResend(email, code, universityName);
    }
    // No email service configured
    else {
      throw new Error('No email service configured. Please set up SMTP or Resend in .env');
    }

    return true;
  } catch (error) {
    console.error('Error sending verification email:', error);
    throw new Error('Failed to send verification email');
  }
}
