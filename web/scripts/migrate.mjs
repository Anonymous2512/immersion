import { readdir, readFile } from 'node:fs/promises'
import pg from 'pg'

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set')
const dir = new URL('../db/migrations/', import.meta.url)
const client = new pg.Client({ connectionString: process.env.DATABASE_URL })
await client.connect()
try {
  await client.query('begin')
  // Two deployments at once must not both apply a migration.
  await client.query('select pg_advisory_xact_lock(727001)')
  await client.query('create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())')
  const { rows } = await client.query('select name from schema_migrations')
  const done = new Set(rows.map((r) => r.name))
  for (const name of (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort()) {
    if (done.has(name)) continue
    await client.query(await readFile(new URL(name, dir), 'utf8'))
    await client.query('insert into schema_migrations (name) values ($1)', [name])
    console.log('applied', name)
  }
  await client.query('commit')
  console.log('database is up to date')
} finally {
  await client.end()
}
