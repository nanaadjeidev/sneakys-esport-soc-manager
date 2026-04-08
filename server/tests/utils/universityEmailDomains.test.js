import { describe, it, expect } from 'vitest';
import {
  normalizeEmailDomain,
  normalizeEmailDomains,
  parseEmailDomainsInput,
  isAcademicEmailDomain,
} from '../../utils/universityEmailDomains.js';

describe('normalizeEmailDomain', () => {
  it('trims whitespace', () => {
    expect(normalizeEmailDomain('  myport.ac.uk  ')).toBe('myport.ac.uk');
  });

  it('lowercases the domain', () => {
    expect(normalizeEmailDomain('MyPort.AC.UK')).toBe('myport.ac.uk');
  });

  it('strips leading @ signs', () => {
    expect(normalizeEmailDomain('@myport.ac.uk')).toBe('myport.ac.uk');
    expect(normalizeEmailDomain('@@myport.ac.uk')).toBe('myport.ac.uk');
  });

  it('strips internal whitespace', () => {
    expect(normalizeEmailDomain('my port.ac.uk')).toBe('myport.ac.uk');
  });
});

describe('normalizeEmailDomains', () => {
  it('deduplicates domains', () => {
    expect(normalizeEmailDomains(['myport.ac.uk', 'MYPORT.AC.UK', 'myport.ac.uk']))
      .toEqual(['myport.ac.uk']);
  });

  it('filters empty strings', () => {
    expect(normalizeEmailDomains(['', 'ox.ac.uk', ''])).toEqual(['ox.ac.uk']);
  });

  it('normalizes each entry', () => {
    expect(normalizeEmailDomains(['  @OX.AC.UK  ', 'eng.ox.ac.uk']))
      .toEqual(['ox.ac.uk', 'eng.ox.ac.uk']);
  });
});

describe('parseEmailDomainsInput', () => {
  it('handles comma-separated string', () => {
    expect(parseEmailDomainsInput('myport.ac.uk, ox.ac.uk'))
      .toEqual(['myport.ac.uk', 'ox.ac.uk']);
  });

  it('handles newline-separated string', () => {
    expect(parseEmailDomainsInput('myport.ac.uk\nox.ac.uk'))
      .toEqual(['myport.ac.uk', 'ox.ac.uk']);
  });

  it('handles mixed comma and newline separators', () => {
    expect(parseEmailDomainsInput('myport.ac.uk,\nox.ac.uk\neng.ox.ac.uk'))
      .toEqual(['myport.ac.uk', 'ox.ac.uk', 'eng.ox.ac.uk']);
  });

  it('handles array input', () => {
    expect(parseEmailDomainsInput(['myport.ac.uk', 'OX.AC.UK']))
      .toEqual(['myport.ac.uk', 'ox.ac.uk']);
  });

  it('returns empty array for non-string, non-array input', () => {
    expect(parseEmailDomainsInput(42)).toEqual([]);
    expect(parseEmailDomainsInput(null)).toEqual([]);
  });

  it('deduplicates case-insensitively', () => {
    expect(parseEmailDomainsInput('ox.ac.uk, OX.AC.UK')).toEqual(['ox.ac.uk']);
  });
});

describe('isAcademicEmailDomain', () => {
  it('accepts .edu domains', () => {
    expect(isAcademicEmailDomain('university.edu')).toBe(true);
  });

  it('accepts .ac.uk domains', () => {
    expect(isAcademicEmailDomain('myport.ac.uk')).toBe(true);
    expect(isAcademicEmailDomain('eng.ox.ac.uk')).toBe(true);
  });

  it('accepts .edu.au domains', () => {
    expect(isAcademicEmailDomain('unimelb.edu.au')).toBe(true);
  });

  it('rejects commercial domains', () => {
    expect(isAcademicEmailDomain('gmail.com')).toBe(false);
    expect(isAcademicEmailDomain('company.co.uk')).toBe(false);
  });

  it('rejects open-enrollment placeholder domains', () => {
    expect(isAcademicEmailDomain('open-myuni')).toBe(false);
  });

  it('rejects bare TLDs', () => {
    expect(isAcademicEmailDomain('edu')).toBe(false);
  });

  it('is case-insensitive', () => {
    expect(isAcademicEmailDomain('MYPORT.AC.UK')).toBe(true);
  });
});
