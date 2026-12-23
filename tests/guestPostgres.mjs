import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, appendFileSync, rmSync, readFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import pg from 'pg'

// Never accept an existing cluster or an application data directory.
export async function withGuestPostgres(runCase) {
  const dir = mkdtempSync(join(tmpdir(), 'guest-progress-'))
  const run = (name, ...args) =>
    spawnSync(join(process.env.PG_BIN || 'C:/Program Files/PostgreSQL/18/bin', name), args, {
      cwd: dir,
      windowsHide: true,
      encoding: 'utf8',
      timeout: 120000,
      stdio: name === 'pg_ctl' ? 'ignore' : 'pipe',
    })
  const ctl = (action) => run('pg_ctl', action, '-D', 'pg18', '-w', '-l', 'pg18.log')
  const probe = createServer()
  await new Promise((resolve) => probe.listen(0, '127.0.0.1', resolve))
  const config = {
    host: '127.0.0.1',
    port: probe.address().port,
    database: 'postgres',
    user: 'test_owner',
    password: randomUUID(),
  }
  await new Promise((resolve) => probe.close(resolve))
  let client
  try {
    writeFileSync(join(dir, 'password'), config.password)
    const init = run(
      'initdb',
      '-D',
      'pg18',
      '-U',
      config.user,
      '-A',
      'scram-sha-256',
      '--pwfile=password',
      '--no-locale',
      '-E',
      'UTF8',
    )
    assert.equal(init.status, 0, init.stderr)
    appendFileSync(
      join(dir, 'pg18', 'postgresql.conf'),
      "\nlisten_addresses='127.0.0.1'\nport=" + config.port + '\n',
    )
    const file = join(dir, 'postgres.json')
    writeFileSync(file, JSON.stringify(config))
    assert.equal(ctl('start').status, 0)

    client = new pg.Client(config)
    await client.connect()
    await client.query(readFileSync('server/database/postgres.sql', 'utf8'))
    const {
      rows: [info],
    } = await client.query('SELECT version(),inet_server_port() AS port,current_database() AS db')
    assert.equal(info.port, config.port)
    console.log(info.version, info.port, info.db)
    await runCase({
      dir,
      file,
      client,
      restart: async () => {
        await client.end()
        assert.equal(ctl('stop').status, 0)
        assert.equal(ctl('start').status, 0)
        client = new pg.Client(config)
        await client.connect()
        const {
          rows: [row],
        } = await client.query(
          "SELECT inet_server_port() AS port, count(*) AS records FROM user_spaces WHERE home_data LIKE '%__personalProgressV1%'",
        )
        assert.equal(row.port, config.port)
        assert(Number(row.records) > 0)
        console.log('PostgreSQL restarted', row)
      },
    })
  } finally {
    await client?.end()
    if (ctl('status').status === 0) assert.equal(ctl('stop').status, 0)
    if (ctl('status').status === 3) rmSync(dir, { recursive: true, force: true })
  }
}
