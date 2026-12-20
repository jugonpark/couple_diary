// Local installs only. Take a dedicated, pre-upgrade DB dump before additive DDL.
import { readFileSync, mkdirSync, mkdtempSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import pg from 'pg'
import assert from 'node:assert/strict'
const database = process.argv[2]
assert.ok(['diary', 'diary_dev', 'diary_test'].includes(database))
const key = database === 'diary' ? 'diary' : 'diary_test'
const {
  host,
  port,
  user,
  password,
  database: original,
} = JSON.parse(readFileSync('.diary/' + key + '-owner.json', 'utf8'))
assert.equal(original, key)
assert.equal(host, '127.0.0.1')
assert.equal(user, 'diary_admin')
assert.ok(Number.isInteger(port) && password)
const db = new pg.Client({ host, port, user, password, database })
await db.connect()
try {
  const missing = []
  for (const table of ['purchase_offsets','support_tickets']) {
    if (!(await db.query('SELECT to_regclass($1) AS name',['public.'+table])).rows[0].name) missing.push(table)
  }
  if (missing.length) {
    await db.query('SELECT room,member,earned FROM public.wardrobes LIMIT 0')
    mkdirSync('.diary/pre-content', { recursive: true })
    const file = join(mkdtempSync('.diary/pre-content/' + database + '-'), 'pair.dump')
    const bin =
      process.env.PG_BIN || (process.platform === 'win32' ? 'C:/Program Files/PostgreSQL/18/bin' : '')
    const options = { windowsHide: true, env: { ...process.env, PGPASSWORD: password } }
    execFileSync(
      join(bin, 'pg_dump'),
      ['-h', host, '-p', String(port), '-U', user, '-w', '-Fc', '-f', file, database],
      options,
    )
    assert.ok(statSync(file).size)
    execFileSync(join(bin, 'pg_restore'), ['--list', file], options)
    const schema = readFileSync('server/database/postgres.sql', 'utf8').split('\n')
    await db.query('BEGIN')
    await db.query('SET LOCAL search_path=public')
    for (const table of missing) {
      const sql=schema.find(line=>line.startsWith('CREATE TABLE '+table+'('))
      assert.ok(sql)
      await db.query(sql)
      await db.query('GRANT SELECT,INSERT,UPDATE,DELETE ON public.'+table+' TO diary_app')
    }
    await db.query('COMMIT')
    console.log('Backup:', file)
  }
  await db.query('SELECT room,member,delta FROM public.purchase_offsets LIMIT 0')
  await db.query('SELECT id,account,message,created,reply,closed FROM public.support_tickets LIMIT 0')
  console.log(database, 'ready')
} finally {
  await db.end()
}
