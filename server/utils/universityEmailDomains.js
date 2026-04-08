const ACADEMIC_DOMAIN_PATTERN = /\.(edu|ac\.uk|edu\.au|ac\.nz|ac\.za|edu\.sg|ac\.jp|edu\.cn|ac\.in|edu\.my|ac\.th|edu\.hk|ac\.kr|edu\.tw|ac\.at|edu\.br|ac\.il|edu\.tr|ac\.id|edu\.ph|ac\.ae|edu\.sa|edu\.eg|ac\.ir|edu\.pk|ac\.lk|edu\.bd|ac\.np|edu\.vn|ac\.mw|edu\.ng|ac\.ug|edu\.gh|ac\.ke|edu\.et|ac\.tz|edu\.zm|ac\.zw|edu\.bw|ac\.mz|ac\.ma|edu\.dz|ac\.tn|edu\.jo|ac\.lb|edu\.sy|ac\.iq|edu\.ye|ac\.om|edu\.kw|ac\.qa|edu\.bh|ac\.cy|edu\.mt|ac\.is|edu\.ee|ac\.lv|edu\.lt|ac\.by|edu\.ua|ac\.md|edu\.ge|ac\.am|edu\.az|ac\.kz|edu\.uz|ac\.tm|edu\.kg|ac\.tj|edu\.mn|ac\.fj|edu\.pg|ac\.ws|edu\.to|ac\.vu|edu\.sb|ac\.ki|edu\.tv|ac\.pw|edu\.mh|ac\.fm|edu\.gu|ac\.mp|edu\.as|ac\.vi|edu\.pr|ac\.do|edu\.jm|ac\.tt|edu\.bb|ac\.gd|edu\.lc|ac\.vc|edu\.ag|ac\.kn|edu\.dm|ac\.ms|edu\.vg|ac\.ky|edu\.bz|ac\.gt|edu\.hn|ac\.sv|edu\.ni|ac\.cr|edu\.pa|ac\.co|edu\.ve|ac\.gy|edu\.sr|ac\.gf|edu\.ec|ac\.pe|edu\.bo|ac\.py|edu\.uy|ac\.ar|edu\.cl|ac\.fk|edu\.gs|ac\.sh|edu\.tc|ac\.bm|edu\.gl|ac\.fo|edu\.ax|edu\.fi|ac\.se|edu\.no|ac\.dk|edu\.de|ac\.pl|edu\.cz|ac\.sk|edu\.hu|ac\.ro|edu\.bg|ac\.gr|edu\.mk|edu\.al|ac\.rs|edu\.hr|ac\.si|edu\.ba|edu\.me|ac\.xk)$/i;

export function normalizeEmailDomain(domain) {
  return domain.trim().toLowerCase().replace(/^@+/, '').replace(/\s+/g, '');
}

export function normalizeEmailDomains(domains) {
  return [...new Set(
    domains
      .map(normalizeEmailDomain)
      .filter(Boolean)
  )];
}

export function parseEmailDomainsInput(input) {
  if (Array.isArray(input)) {
    return normalizeEmailDomains(input);
  }

  if (typeof input !== 'string') {
    return [];
  }

  return normalizeEmailDomains(input.split(/[\n,]+/));
}

export function isAcademicEmailDomain(domain) {
  return ACADEMIC_DOMAIN_PATTERN.test(domain);
}

export async function findUniversityByEmail(db, email, options = {}) {
  const { requireActive = false } = options;
  const conditions = [];
  const values = [email];

  if (requireActive) {
    conditions.push('u.is_disabled = FALSE');
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const result = await db.query(
    `SELECT u.uni_id, u.uni_name, u.email_domain, u.email_domains, u.open_enrollment,
            matched.domain AS matched_domain
     FROM University u
     JOIN LATERAL (
       SELECT domain
       FROM unnest(u.email_domains) AS domain
       WHERE $1 LIKE '%@' || domain
          OR $1 LIKE '%@%.' || domain
       ORDER BY LENGTH(domain) DESC
       LIMIT 1
     ) matched ON TRUE
     ${whereClause}
     ORDER BY LENGTH(matched.domain) DESC, u.uni_id ASC
     LIMIT 1`,
    values
  );

  return result.rows[0] || null;
}
