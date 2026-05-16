import pg from 'pg'

// Keep DATE columns as 'YYYY-MM-DD' strings: converting them to Date would apply a timezone.
pg.types.setTypeParser(pg.types.builtins.DATE, (value) => value)

const shared = globalThis as unknown as { pool?: pg.Pool }

export function db(): pg.Pool {
  if (!shared.pool) {
    if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set')
    shared.pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 10, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 10_000 })
    shared.pool.on('error', (error) => console.error('idle database connection failed:', error.message))
  }
  return shared.pool
}

export async function transaction<T>(work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await db().connect()
  let broken: Error | undefined
  try {
    await client.query('begin')
    const result = await work(client)
    await client.query('commit')
    return result
  } catch (error) {
    await client.query('rollback').catch((e) => { broken = e })
    throw error
  } finally {
    client.release(broken)
  }
}
