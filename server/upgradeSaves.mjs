// Run once per existing PostgreSQL database with its owner, after backing up.
import { readFileSync } from 'node:fs'
import pg from 'pg'
const [file, role] = process.argv.slice(2)
if (!file || !role) throw Error('Expected owner config and app role')
const db = new pg.Client(JSON.parse(readFileSync(file, 'utf8')))
await db.connect()
try {
  await db.query('BEGIN')
  await db.query("SET LOCAL lock_timeout='3s'")
  await db.query('ALTER TABLE public.entries ADD COLUMN IF NOT EXISTS version BIGINT NOT NULL DEFAULT 0')
  await db.query(
    'CREATE TABLE IF NOT EXISTS public.save_receipts (request_id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL)',
  )
  await db.query('GRANT SELECT,INSERT ON public.save_receipts TO ' + pg.escapeIdentifier(role))
  await db.query('COMMIT')
  console.log('Save schema ready:', db.database)
} catch (error) {
  await db.query('ROLLBACK')
  throw error
} finally {
  await db.end()
}
