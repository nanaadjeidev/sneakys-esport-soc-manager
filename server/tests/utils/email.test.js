import { describe, it, expect } from 'vitest';
import {
  generateVerificationCode,
  buildTrialSignupConfirmationEmail,
  buildWelfareAssignedEmail,
  buildCommitteeRoleEmail,
  buildScrimResultEmail,
  buildReportReceivedEmail,
  buildTeamInviteEmail,
  buildEventRsvpEmail,
  buildEventReminderEmail,
  buildEventBlastEmail
} from '../../utils/email.js';

describe('email utils', () => {
  it('generates 6-digit codes', () => {
    const code = generateVerificationCode();
    expect(code).toMatch(/^\\d{6}$/);
  });

  it('builds trial signup email', () => {
    const { subject, html } = buildTrialSignupConfirmationEmail({ gameName: 'Valorant', uniName: 'UoP', trialDate: '1 Jan' });
    expect(subject).toContain('Valorant');
    expect(html).toContain('Trial signup');
  });

  it('builds welfare assigned email', () => {
    const { subject, html } = buildWelfareAssignedEmail({ ticketRef: 'W-001', assigneeName: 'Alex' });
    expect(subject).toContain('Welfare');
    expect(html).toContain('W-001');
  });

  it('builds committee role email', () => {
    const { subject, html } = buildCommitteeRoleEmail({ recipientName: 'Sam', roleName: 'President', uniName: 'UoP' });
    expect(subject).toContain('Committee');
    expect(html).toContain('President');
  });

  it('builds scrim result email', () => {
    const { subject, html } = buildScrimResultEmail({ matchType: 'Scrim', opponentName: 'ABC', scoreSummary: '2-1', isWin: true });
    expect(subject).toContain('Scrim');
    expect(html).toContain('2-1');
  });

  it('builds report received email', () => {
    const { subject, html } = buildReportReceivedEmail({ reportType: 'Welfare', status: 'Open' });
    expect(subject).toContain('Report');
    expect(html).toContain('Welfare');
  });

  it('builds team invite email', () => {
    const { subject, html } = buildTeamInviteEmail({ teamName: 'Alpha', gameName: 'League' });
    expect(subject).toContain('Alpha');
    expect(html).toContain('League');
  });

  it('builds event rsvp email', () => {
    const { subject, html } = buildEventRsvpEmail({ eventTitle: 'Tryouts', rsvpStatus: 'Yes', eventDate: '1 Feb', location: 'Campus' });
    expect(subject).toContain('Tryouts');
    expect(html).toContain('Campus');
  });

  it('builds event reminder email', () => {
    const { subject, html } = buildEventReminderEmail({ eventTitle: 'Finals', eventDate: '2 Feb', location: 'Hall', offsetLabel: 'Tomorrow' });
    expect(subject).toContain('Finals');
    expect(html).toContain('Tomorrow');
  });

  it('builds event blast email', () => {
    const { subject, html } = buildEventBlastEmail({ eventTitle: 'Meetup', coordinatorMessage: 'Be there', eventDate: '3 Feb', location: 'Room 1' });
    expect(subject).toContain('Meetup');
    expect(html).toContain('Be there');
  });
});
