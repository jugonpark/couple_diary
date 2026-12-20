// One-time import into an EMPTY, dedicated database. Stop writes before running.
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { strict as assert } from 'node:assert'
import pg from 'pg'

const [source, ownerFile, role] = process.argv.slice(2)
if (!source || !ownerFile || !role) throw Error('Expected SQLite file, owner config and app role')
const config = JSON.parse(readFileSync(ownerFile, 'utf8'))
const schema = readFileSync(new URL('./database/postgres.sql', import.meta.url), 'utf8')
const tables = new Set([...schema.matchAll(/CREATE TABLE (\w+)/g)].map((m) => m[1]))
const src = new DatabaseSync(source, { readOnly: true })
const dest = new pg.Client(config)
const ident = pg.escapeIdentifier
let count = 0
try {
  src.exec('BEGIN')
  assert.equal(src.prepare('PRAGMA integrity_check').get().integrity_check, 'ok')
  await dest.connect()
  await dest.query('BEGIN')
  await dest.query('SET LOCAL search_path TO public')
  assert.equal((await dest.query("SELECT 1 FROM pg_tables WHERE schemaname='public'")).rowCount, 0)
  await dest.query(schema)
  for (const { name } of src.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()) {
    if (name === 'sqlite_sequence' || name === 'sessions') continue
    if (!tables.has(name)) throw Error('Unmapped table: ' + name)
    const table = ident(name)
    const order = ['entries', 'camp_dishes', 'star_discoveries', 'sky_collection'].includes(name)
    const columns = src
      .prepare('PRAGMA table_info(' + table + ')')
      .all()
      .map((c) => c.name)
    if (order) columns.push('rowid')
    const names = columns.map((c) => ident(c.toLowerCase())).join(',')
    const params = columns.map((_, i) => '$' + (i + 1)).join(',')
    const insert = 'INSERT INTO ' + table + ' (' + names + ') VALUES (' + params + ') RETURNING ' + names
    const stmt = src.prepare('SELECT ' + names + ' FROM ' + table + ' ORDER BY rowid')
    stmt.setReturnArrays(true)
    for (const values of stmt.iterate()) {
      const result = await dest.query({ text: insert, values, rowMode: 'array' })
      if (
        !values.every(
          (v, i) => v === result.rows[0][i] || (Number.isSafeInteger(v) && String(v) === result.rows[0][i]),
        )
      )
        throw Error('Row mismatch: ' + name)
      count++
    }
    const key = order ? 'rowid' : ['space_mail', 'space_news'].includes(name) ? 'id' : null
    if (key)
      await dest.query(
        'SELECT setval(pg_get_serial_sequence($1,$2),COALESCE(max(' + key + '),0)+1,false) FROM ' + table,
        [name, key],
      )
  }
  await dest.query('GRANT USAGE ON SCHEMA public TO ' + ident(role))
  await dest.query('GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO ' + ident(role))
  await dest.query('GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA public TO ' + ident(role))
  await dest.query('COMMIT')
  console.log('PostgreSQL schema:', tables.size, 'tables, verified rows:', count, '(sessions excluded)')
} catch (error) {
  await dest.query('ROLLBACK').catch(() => {})
  console.error('Import aborted:', error.code || error.message)
  process.exitCode = 1
} finally {
  src.close()
  await dest.end()
}
