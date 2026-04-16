/**
 * Committee-scoped authorization middleware.
 *
 * These functions are used by committee sub-routes and discord-integration routes
 * to enforce committee membership and president-level access.
 *
 * Implementations based on server/routes/discord-integration.js lines 15-67.
 * Zero behaviour change — this is a structural move only.
 */

/**
 * Require the requesting user to be an active committee member of the university.
 * Uses :uni_id route param.
 */
export async function requireCommitteeMember(req, res, next) {
  if (!req.session?.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }
  const { uni_id } = req.params;
  const result = await req.db.query(
    `SELECT EXISTS (
       SELECT 1 FROM usercommitteerole ucr
       JOIN committeerole cr ON ucr.role_id = cr.role_id
       WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE
     ) as is_member`,
    [req.session.userId, uni_id]
  );
  if (!result.rows[0].is_member) {
    return res.status(403).json({ error: 'Not a committee member' });
  }
  next();
}

/**
 * Require the requesting user to hold the President role in the university.
 * Uses :uni_id route param.
 */
export async function requirePresidentRole(req, res, next) {
  const { uni_id } = req.params;
  const result = await req.db.query(
    `SELECT EXISTS (
       SELECT 1 FROM usercommitteerole ucr
       JOIN committeerole cr ON ucr.role_id = cr.role_id
       WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE
         AND cr.is_president = TRUE
     ) as is_president`,
    [req.session.userId, uni_id]
  );
  if (!result.rows[0].is_president) {
    return res.status(403).json({ error: 'President only' });
  }
  next();
}

/**
 * Require the requesting user to be a President OR hold admin permission in the university.
 * Uses :uni_id route param.
 */
export async function requirePresidentOrAdmin(req, res, next) {
  const { uni_id } = req.params;
  const result = await req.db.query(
    `SELECT EXISTS (
       SELECT 1 FROM usercommitteerole ucr
       JOIN committeerole cr ON ucr.role_id = cr.role_id
       LEFT JOIN rolepermission rp ON rp.role_id = cr.role_id
       WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE
         AND (cr.is_president = TRUE OR rp.permission_type = 'admin')
     ) as has_access`,
    [req.session.userId, uni_id]
  );
  if (!result.rows[0].has_access) {
    return res.status(403).json({ error: 'President or admin only' });
  }
  next();
}
