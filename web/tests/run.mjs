// Starts a throwaway PostgreSQL and the built web app, then runs every *.test.mjs against them.
// Run `npm run build` first.
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import EmbeddedPostgres from 'embedded-postgres'

const PORT = 3199
const PG_PORT = 54329
const databaseDir = join(await mkdtemp(join(tmpdir(), 'immersion-test-')), 'pg')
const postgres = new EmbeddedPostgres({ databaseDir, port: PG_PORT, user: 'postgres', password: 'postgres', persistent: true, initdbFlags: ['--encoding=UTF8', '--locale=C'], onLog: () => {} })
const env = {
  ...process.env, NODE_ENV: 'production', NODE_NO_WARNINGS: '1', APP_TIMEZONE: 'Asia/Kolkata',
  DATABASE_URL: `postgres://postgres:postgres@localhost:${PG_PORT}/immersion`, APP_SECRET: randomBytes(32).toString('hex'),
  ADMIN_EMAIL: 'admin@test.local', ADMIN_NAME: 'Test Admin', ADMIN_PASSWORD: randomBytes(12).toString('hex'), BASE_URL: `http://localhost:${PORT}`,
}
const run = (args, options = {}) => new Promise((resolve) => spawn(process.execPath, args, { env, stdio: 'inherit', ...options }).on('exit', resolve))

let server
let code = 1
try {
  await postgres.initialise()
  await postgres.start()
  await postgres.createDatabase('immersion')
  if (await run(['scripts/migrate.mjs'])) throw new Error('migration failed')
  if (await run(['scripts/migrate.mjs'])) throw new Error('running migrations twice failed')
  if (await run(['scripts/create-admin.mjs'])) throw new Error('admin setup failed')
  server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], { env, stdio: ['ignore', 'ignore', 'inherit'] })
  for (let i = 0; i < 60 && !(await fetch(env.BASE_URL).catch(() => null)); i++) await new Promise((r) => setTimeout(r, 500))
  const files = (await readdir('tests')).filter((f) => f.endsWith('.test.mjs')).map((f) => `tests/${f}`)
  code = await run(['--test', '--test-concurrency=1', '--test-reporter=spec', ...files])
} finally {
  server?.kill()
  await postgres.stop()
  await rm(join(databaseDir, '..'), { recursive: true, force: true, maxRetries: 5, retryDelay: 300 })
}
process.exit(code)
