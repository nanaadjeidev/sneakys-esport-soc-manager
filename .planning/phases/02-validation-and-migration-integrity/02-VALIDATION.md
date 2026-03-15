---
phase: 2
slug: validation-and-migration-integrity
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-03-15
---

# Phase 2 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | vitest |
| **Config file** | `server/vitest.config.js` |
| **Quick run command** | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run --reporter=verbose 2>&1 | tail -20` |
| **Full suite command** | `TEST_DATABASE_URL=postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test npx vitest run` |
| **Estimated runtime** | ~45 seconds |

---

## Sampling Rate

- **After every task commit:** Run quick run command
- **After every plan wave:** Run full suite command
- **Before `/gsd:verify-work`:** Full suite must be green
- **Max feedback latency:** 45 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|-----------|-------------------|-------------|--------|
| 2-W0-01 | validate-mw | 0 | VAL-01..05 | unit | `npx vitest run server/tests/middleware/validate.test.js` | ❌ W0 | ⬜ pending |
| 2-01-01 | migrations | 1 | FRAG-01 | unit | `node scripts/check-migration-prefixes.js` | ❌ W0 | ⬜ pending |
| 2-01-02 | migrations | 1 | FRAG-01 | integration | full suite — migration rename must not break DB setup | ✅ | ⬜ pending |
| 2-02-01 | validate-mw | 1 | VAL-01..05 | unit | `npx vitest run server/tests/middleware/validate.test.js` | ❌ W0 | ⬜ pending |
| 2-03-01 | auth | 2 | VAL-01 | integration | `npx vitest run server/tests/app/authRoutes.test.js` | ✅ | ⬜ pending |
| 2-04-01 | scrims | 2 | VAL-03 | integration | `npx vitest run server/tests/app/scrimsRoutes.test.js` | ✅ | ⬜ pending |
| 2-05-01 | users+settings | 2 | VAL-05 | integration | `npx vitest run server/tests/app/userRoutes.test.js` | ✅ | ⬜ pending |
| 2-06-01 | admin | 2 | VAL-04 | integration | `npx vitest run server/tests/app/adminRoutes.test.js` | ✅ | ⬜ pending |
| 2-07-01 | committee | 2 | VAL-02 | integration | `npx vitest run server/tests/app/committeeRoutes.test.js` | ✅ | ⬜ pending |
| 2-08-01 | pool-health | 3 | VAL-06 | unit | `npx vitest run server/tests/middleware/validate.test.js` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `server/tests/middleware/validate.test.js` — unit test stubs for the `validate()` middleware factory (VAL-01..05)
- [ ] `scripts/check-migration-prefixes.js` — lint script that scans `database/migrations/` and exits non-zero if duplicate numeric prefixes are found (FRAG-01)

*Existing test infrastructure (vitest, createTestApp helper, route test files) covers all other phase requirements.*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Pool health check fires on DB disconnect | VAL-06 | Requires killing DB connection mid-run; not safe in CI | Start server, stop postgres, check logs for `db.pool.unreachable` warn; restart postgres, check for `db.pool.recovered` info |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 45s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
