import { describe, it, expect } from 'vitest';
import { getIp, ctx } from '../../utils/logContext.js';

describe('logContext', () => {
  it('gets ip from cf header', () => {
    const req = { headers: { 'cf-connecting-ip': '1.2.3.4' } };
    expect(getIp(req)).toBe('1.2.3.4');
  });

  it('gets ip from x-forwarded-for', () => {
    const req = { headers: { 'x-forwarded-for': '5.6.7.8, 9.10.11.12' } };
    expect(getIp(req)).toBe('5.6.7.8');
  });

  it('builds context with ip and extra fields', () => {
    const req = { headers: { 'cf-connecting-ip': '9.9.9.9' } };
    const res = ctx(req, { userId: 123 });
    expect(res.ip).toBe('9.9.9.9');
    expect(res.userId).toBe(123);
  });
});
