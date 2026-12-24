#!/usr/bin/env node
/**
 * Lint check: ensures all files in database/migrations/ have unique NNN_ numeric prefixes
 * and that no files lack a numeric prefix.
 * Exits 1 if any issues found.
 */
import { readdirSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const migrationsDir = resolve(__dirname, '../../database/migrations');

const files = readdirSync(migrationsDir).filter(f => f.endsWith('.sql'));

const errors = [];

// Check for files without a numeric prefix
const unnamed = files.filter(f => !/^\d{3}/.test(f));
if (unnamed.length > 0) {
  errors.push(`Non-standard filenames (missing NNN_ prefix): ${unnamed.join(', ')}`);
}

// Check for duplicate numeric prefixes
const prefixes = files
  .map(f => f.match(/^(\d+)/)?.[1])
  .filter(Boolean);
const seen = new Set();
const dupes = new Set();
for (const p of prefixes) {
  if (seen.has(p)) dupes.add(p);
  seen.add(p);
}
if (dupes.size > 0) {
  errors.push(`Duplicate migration prefixes: ${[...dupes].join(', ')}`);
}

if (errors.length > 0) {
  console.error('Migration lint FAILED:');
  errors.forEach(e => console.error(' -', e));
  process.exit(1);
}

console.log(`Migrations OK: ${files.length} files`);
