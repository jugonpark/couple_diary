import { readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join, dirname } from 'node:path'
import { randomBytes } from 'node:crypto'
import pg from 'pg'
import assert from 'node:assert/strict'

export async function postgresOnline(dir) {
  const admin = JSON.parse(readFileSync(process.env.DIARY_TEST_OWNER, 'utf8'))
  const app = JSON.parse(readFileSync(process.env.DIARY_TEST_CONFIG, 'utf8'))
  assert.equal(admin.database, 'diary_test')
  assert.equal(app.database, 'diary_test')
  assert.equal(admin.host, '127.0.0.1')
  assert.equal(app.host, admin.host)
  assert.equal(app.port, admin.port)
  const control = new pg.Client(admin)
  await control.connect()
  const created = []
  async function create() {
    const database = 'diary_e2e_' + randomBytes(8).toString('hex')
    await control.query('CREATE DATABASE ' + database)
    created.push(database)
    await control.query('REVOKE ALL ON DATABASE ' + database + ' FROM PUBLIC')
    await control.query('GRANT CONNECT ON DATABASE ' + database + ' TO ' + pg.escapeIdentifier(app.user))
    return database
  }
  const database = await create()
  const client = new pg.Client({ ...admin, database })
  await client.connect()
  await client.query(readFileSync('server/database/postgres.sql', 'utf8'))
  const role = pg.escapeIdentifier(app.user)
  await client.query('GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO ' + role)
  await client.query('GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA public TO ' + role)
  await client.end()
  writeFileSync(join(dir, 'postgres.json'), JSON.stringify({ ...app, database }), { mode: 0o600 })
  return {
    async restore(file, browserScenario = true) {
      const database = await create()
      const bin =
        process.env.PG_BIN || (process.platform === 'win32' ? 'C:/Program Files/PostgreSQL/18/bin' : '')
      execFileSync(join(bin, 'pg_restore'), ['--exit-on-error', '--no-password', '-d', database, file], {
        windowsHide: true,
        env: {
          ...process.env,
          PGHOST: admin.host,
          PGPORT: String(admin.port),
          PGUSER: admin.user,
          PGPASSWORD: admin.password,
        },
      })
      const c = new pg.Client({ ...app, database })
      await c.connect()
      try {
        assert.equal((await c.query('SELECT count(*) FROM sessions')).rows[0].count, '0')
        if (browserScenario) {
          assert.equal((await c.query("SELECT count(*) FROM entries WHERE kind='사진'")).rows[0].count, '1')
          assert.equal(
            (await c.query("SELECT count(*) FROM entries WHERE text='첫 번째 여행' AND visibility='shared'"))
              .rows[0].count,
            '1',
          )
        }
      } finally {
        await c.end()
      }
      writeFileSync(join(dirname(file), 'postgres.json'), JSON.stringify({ ...app, database }), {
        mode: 0o600,
      })
    },
    async close() {
      for (const db of created) await control.query('DROP DATABASE ' + db + ' WITH (FORCE)')
      await control.end()
    },
  }
}
