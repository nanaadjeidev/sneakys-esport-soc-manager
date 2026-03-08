import { describe, it, expect } from 'vitest';
import { sanitizeText } from '../../utils/sanitize.js';

describe('sanitizeText', () => {
  it('returns null for null', () => {
    expect(sanitizeText(null)).toBe(null);
  });

  it('returns undefined for undefined', () => {
    expect(sanitizeText(undefined)).toBe(undefined);
  });

  it('returns plain text unchanged', () => {
    expect(sanitizeText('plain text')).toBe('plain text');
  });

  it('strips script tags', () => {
    expect(sanitizeText('hello <script>alert(1)</script>world')).toBe('hello world');
  });

  it('strips formatting tags', () => {
    expect(sanitizeText('<b>bold text</b>')).toBe('bold text');
  });

  it('strips nested tags', () => {
    expect(sanitizeText('<div><span>nested content</span></div>')).toBe('nested content');
  });

  it('leaves encoded entities as is (not tags)', () => {
    expect(sanitizeText('&lt;b&gt;encoded&lt;/b&gt;')).toBe('&lt;b&gt;encoded&lt;/b&gt;');
  });

  it('coerces non-string to string', () => {
    expect(sanitizeText(123)).toBe('123');
  });
});