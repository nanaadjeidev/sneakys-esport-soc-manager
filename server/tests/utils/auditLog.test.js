import { describe, it, expect } from 'vitest';
import {
  logCommitteeAction,
  sendDiscordAuditLog,
  welfareAuditEmbed,
  trialAuditEmbed,
  teamAuditEmbed,
  taskAuditEmbed,
  discordAuditEmbed
} from '../../utils/auditLog.js';

describe('auditLog embeds', () => {
  it('builds welfare embed', () => {
    const embed = welfareAuditEmbed('created', { ref: 'W-1', subject: 'Test', actorName: 'Alex', detail: 'Note' });
    expect(embed.title).toContain('Welfare');
  });

  it('builds trial embed', () => {
    const embed = trialAuditEmbed('updated', { trialName: 'Tryouts', gameName: 'Valorant', actorName: 'Sam', detail: 'Edited' });
    expect(embed.title).toContain('Trial');
  });

  it('builds team embed', () => {
    const embed = teamAuditEmbed('added', { teamName: 'Alpha', memberName: 'Chris', actorName: 'Dana', detail: 'Added' });
    expect(embed.title).toContain('Team');
  });

  it('builds task embed', () => {
    const embed = taskAuditEmbed('created', { taskTitle: 'Prep', actorName: 'Lee', priority: 'High', assignee: 'Jo' });
    expect(embed.title).toContain('Task');
  });

  it('builds discord embed', () => {
    const embed = discordAuditEmbed('sync', { detail: 'OK', actorName: 'Bot' });
    expect(embed.title).toContain('Discord');
  });

  it('logs committee action without throwing', async () => {
    const db = { query: async () => ({}) };
    await logCommitteeAction(db, 1, 2, 'add_member', 'user', 3, { note: 'x' });
  });

  it('sends discord audit log with mock client', async () => {
    const pool = { query: async () => ({ rows: [{ audit_log_channel_id: '10', committee_guild_id: '1', discord_guild_id: null }] }) };
    const sent = { called: false };
    const botClient = {
      guilds: {
        cache: new Map([['1', {
          channels: {
            fetch: async () => ({
              isTextBased: () => true,
              send: async () => { sent.called = true; }
            })
          }
        }]])
      }
    };
    await sendDiscordAuditLog(pool, botClient, 1, { title: 'Test', description: 'Desc' });
    expect(sent.called).toBe(true);
  });
});
