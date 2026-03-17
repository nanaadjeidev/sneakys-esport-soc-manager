import sanitizeHtml from 'sanitize-html';

// Strip ALL HTML tags — no allowlist.
// Applied at write time (INSERT/UPDATE), not read time.
// Revisit allowlist when a rich-text editor is introduced (per SEC-06 locked decision).
export function sanitizeText(value) {
  if (value == null) return value;
  return sanitizeHtml(String(value), { allowedTags: [], allowedAttributes: {} });
}
