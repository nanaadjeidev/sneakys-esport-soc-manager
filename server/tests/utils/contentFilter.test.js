import { describe, it, expect } from 'vitest';
import {
  containsOffensiveContent,
  checkContentWarnings,
  sanitiseText,
  validateTemplateName,
  validateTemplateDescription
} from '../../utils/contentFilter.js';

describe('contentFilter', () => {
  it('detects offensive content with obfuscation', () => {
    const res = containsOffensiveContent('n1gg3r');
    expect(res.isOffensive).toBe(true);
    expect(res.reason).toBeTruthy();
  });

  it('returns clean result for safe text', () => {
    const res = containsOffensiveContent('Hello esports world');
    expect(res.isOffensive).toBe(false);
    expect(res.reason).toBe(null);
  });

  it('flags warnings for caps and repeats', () => {
    const res = checkContentWarnings('THIS IS SO BAD!!!!!!');
    expect(res.hasWarnings).toBe(true);
    expect(res.warnings.length).toBeGreaterThan(0);
  });

  it('sanitises html entities', () => {
    expect(sanitiseText('<script>alert(\"x\")</script>')).toBe('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
  });

  it('validates template name length and content', () => {
    expect(validateTemplateName('ab').valid).toBe(false);
    expect(validateTemplateName('Valid Name').valid).toBe(true);
  });

  it('validates template description length and content', () => {
    expect(validateTemplateDescription(null).valid).toBe(true);
    expect(validateTemplateDescription('x'.repeat(2001)).valid).toBe(false);
  });
});
