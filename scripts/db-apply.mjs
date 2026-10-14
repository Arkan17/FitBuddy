#!/usr/bin/env node
/**
 * Applies supabase/migrations/*.sql (once) and supabase/seed.sql (always, it is idempotent)
 * through the Supabase Management API. No Docker or psql needed.
 *
 *   SUPABASE_ACCESS_TOKEN=sbp_... SUPABASE_PROJECT_REF=abcd1234 node scripts/db-apply.mjs [--seed-only]
 *
 * Both values can also live in a git-ignored .env.local file next to package.json.
 * The access token is a personal token from https://supabase.com/dashboard/account/tokens;
 * it is never bundled into the app.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const envFile = join(root, '.env.local');
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}

const token = process.env.SUPABASE_ACCESS_TOKEN;
const ref = process.env.SUPABASE_PROJECT_REF;
if (!token || !ref) {
  console.error('Set SUPABASE_ACCESS_TOKEN and SUPABASE_PROJECT_REF (env or .env.local).');
  process.exit(1);
}

async function query(sql) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: sql }),
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`${res.status}: ${body}`);
  return body ? JSON.parse(body) : null;
}

async function migrate() {
  await query(
    'create schema if not exists fitsaathi_meta; create table if not exists fitsaathi_meta.migrations (name text primary key, applied_at timestamptz not null default now());',
  );
  const applied = new Set((await query('select name from fitsaathi_meta.migrations')).map((r) => r.name));
  const dir = join(root, 'supabase/migrations');
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    if (applied.has(file)) continue;
    console.log(`Applying ${file}`);
    const name = file.replace(/'/g, "''");
    await query(`begin;\n${readFileSync(join(dir, file), 'utf8')}\ninsert into fitsaathi_meta.migrations (name) values ('${name}');\ncommit;`);
  }
}

async function seed() {
  const statements = readFileSync(join(root, 'supabase/seed.sql'), 'utf8').split(/;\n\n/).filter((s) => s.trim());
  console.log(`Seeding (${statements.length} statements)`);
  for (const s of statements) await query(`${s};`);
}

try {
  if (!process.argv.includes('--seed-only')) await migrate();
  await seed();
  const [counts] = await query(
    'select (select count(*) from public.foods) as foods, (select count(*) from public.exercises) as exercises, (select count(*) from public.focus_areas) as focus_areas',
  );
  console.log('Done:', counts);
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
