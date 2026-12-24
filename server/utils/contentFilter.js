/**
 * Content Filter Utility
 * Filters offensive content from user-generated text
 */

// Common offensive terms (intentionally obfuscated patterns)
const BANNED_PATTERNS = [
  // Slurs and hate speech patterns (regex)
  /\bn[i1!]gg[ae3]r?s?\b/i,
  /\bf[a4]gg?[o0]t?s?\b/i,
  /\br[e3]t[a4]rd(ed|s)?\b/i,
  /\bk[i1]k[e3]s?\b/i,
  /\bsp[i1]c(k)?s?\b/i,
  /\bch[i1]nk?s?\b/i,
  /\bgook?s?\b/i,
  /\bw[e3]tb[a4]ck?s?\b/i,
  /\btr[a4]nn(y|ie)?s?\b/i,
  /\bdyk[e3]s?\b/i,

  // Explicit content
  /\bc[u0]nt?s?\b/i,
  /\bwh[o0]r[e3]s?\b/i,
  /\bsl[u0]ts?\b/i,

  // Violent threats
  /\bk[i1]ll\s*(yourself|urself|your\s*self)\b/i,
  /\bk[y4]s\b/i,
  /\bsuicide\s*encouragement\b/i,

  // Nazi/white supremacist references
  /\b(heil|sieg)\s*h[i1]tl[e3]r\b/i,
  /\b1488\b/,
  /\bwh[i1]t[e3]\s*p[o0]w[e3]r\b/i,
  /\bss\s*b[o0]lts?\b/i,
];

// Less severe words that might be flagged but not blocked
const WARNING_PATTERNS = [
  /\bstupid\b/i,
  /\bidiot\b/i,
  /\bdumb\b/i,
  /\bloser\b/i,
];

/**
 * Check if text contains offensive content
 * @param {string} text - Text to check
 * @returns {{ isOffensive: boolean, reason: string | null }}
 */
function containsOffensiveContent(text) {
  if (!text || typeof text !== 'string') {
    return { isOffensive: false, reason: null };
  }

  const normalizedText = text
    .replace(/[_\-\.]/g, '')  // Remove common separator chars
    .replace(/0/g, 'o')       // Common substitutions
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/\$/g, 's')
    .replace(/@/g, 'a');

  for (const pattern of BANNED_PATTERNS) {
    if (pattern.test(text) || pattern.test(normalizedText)) {
      return {
        isOffensive: true,
        reason: 'Content contains prohibited language'
      };
    }
  }

  return { isOffensive: false, reason: null };
}

/**
 * Check if text has any warnings (not blocked, but flagged)
 * @param {string} text - Text to check
 * @returns {{ hasWarnings: boolean, warnings: string[] }}
 */
function checkContentWarnings(text) {
  if (!text || typeof text !== 'string') {
    return { hasWarnings: false, warnings: [] };
  }

  const warnings = [];

  for (const pattern of WARNING_PATTERNS) {
    if (pattern.test(text)) {
      warnings.push('Contains potentially negative language');
      break; // Only add one warning for this category
    }
  }

  // Check for excessive caps (shouting)
  const upperCount = (text.match(/[A-Z]/g) || []).length;
  const lowerCount = (text.match(/[a-z]/g) || []).length;
  if (upperCount > 10 && upperCount > lowerCount * 2) {
    warnings.push('Contains excessive capitalisation');
  }

  // Check for spam patterns (repeated characters)
  if (/(.)\1{5,}/.test(text)) {
    warnings.push('Contains repeated characters');
  }

  return {
    hasWarnings: warnings.length > 0,
    warnings
  };
}

/**
 * Sanitise text for display (basic XSS prevention)
 * @param {string} text - Text to sanitise
 * @returns {string}
 */
function sanitiseText(text) {
  if (!text || typeof text !== 'string') {
    return '';
  }

  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .trim();
}

/**
 * Validate template name
 * @param {string} name - Template name to validate
 * @returns {{ valid: boolean, error: string | null }}
 */
function validateTemplateName(name) {
  if (!name || typeof name !== 'string') {
    return { valid: false, error: 'Template name is required' };
  }

  const trimmed = name.trim();

  if (trimmed.length < 3) {
    return { valid: false, error: 'Template name must be at least 3 characters' };
  }

  if (trimmed.length > 200) {
    return { valid: false, error: 'Template name must be less than 200 characters' };
  }

  const offensiveCheck = containsOffensiveContent(trimmed);
  if (offensiveCheck.isOffensive) {
    return { valid: false, error: offensiveCheck.reason };
  }

  return { valid: true, error: null };
}

/**
 * Validate template description
 * @param {string} description - Template description to validate
 * @returns {{ valid: boolean, error: string | null }}
 */
function validateTemplateDescription(description) {
  if (!description) {
    return { valid: true, error: null }; // Description is optional
  }

  if (typeof description !== 'string') {
    return { valid: false, error: 'Description must be text' };
  }

  if (description.length > 2000) {
    return { valid: false, error: 'Description must be less than 2000 characters' };
  }

  const offensiveCheck = containsOffensiveContent(description);
  if (offensiveCheck.isOffensive) {
    return { valid: false, error: offensiveCheck.reason };
  }

  return { valid: true, error: null };
}

export {
  containsOffensiveContent,
  checkContentWarnings,
  sanitiseText,
  validateTemplateName,
  validateTemplateDescription,
};
