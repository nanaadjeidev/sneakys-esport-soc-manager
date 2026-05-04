/**
 * Standardised error response helper.
 *
 * Usage: sendError(res, 500, 'Failed to fetch universities')
 * Produces: HTTP 500 { "error": "Failed to fetch universities" }
 *
 * Convention:
 *   - Use sendError() in ALL catch blocks and validation failures.
 *   - Use res.json({ message: '...' }) for SUCCESS confirmations only.
 *   - The { error: string } shape is canonical - do not use { message } for errors.
 */
export function sendError(res, status, message) {
  return res.status(status).json({ error: message });
}
