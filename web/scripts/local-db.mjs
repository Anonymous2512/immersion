// Runs a real PostgreSQL server for development, with data kept in .pgdata. Ctrl+C stops it.
import { existsSync } from 'node:fs'
import EmbeddedPostgres from 'embedded-postgres'

const databaseDir = process.env.PGDATA_DIR ?? '.pgdata'
const port = Number(process.env.PGPORT ?? 5433)
const server = new EmbeddedPostgres({
  databaseDir, port, user: 'postgres', password: 'postgres', persistent: true,
  initdbFlags: ['--encoding=UTF8', '--locale=C'], onLog: () => {},
})
const fresh = !existsSync(databaseDir)
if (fresh) await server.initialise()
await server.start()
if (fresh) await server.createDatabase('immersion')
console.log(`PostgreSQL ready: postgres://postgres:postgres@localhost:${port}/immersion`)
process.on('SIGINT', async () => { await server.stop(); process.exit() })
