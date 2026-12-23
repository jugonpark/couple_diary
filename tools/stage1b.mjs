import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { randomBytes, createHash, X509Certificate } from 'node:crypto'
import { resolve } from 'node:path'
import { spawn } from 'node:child_process'
import assert from 'node:assert/strict'
import pg from 'pg'

const dir = resolve('../data')
const origin = 'https://127.0.0.1:8443'
const tls = process.env.DIARY_LOCAL_TLS_DIR
const cert = new X509Certificate(readFileSync(resolve(tls, 'cert.pem')))
assert(cert.checkIP('127.0.0.1') && Date.parse(cert.validTo) > Date.now())
if (process.argv[2] === 'open') {
  const pin = createHash('sha256').update(cert.publicKey.export({type:'spki',format:'der'})).digest('base64')
  const chrome = resolve(process.env.ProgramFiles, 'Google/Chrome/Application/chrome.exe')
  spawn(chrome, ['--user-data-dir=' + resolve('../chrome'), '--no-first-run', '--no-default-browser-check',
    '--ignore-certificate-errors-spki-list=' + pin, origin], { detached:true, stdio:'ignore' }).unref()
  process.exit(0)
}
assert.equal(process.argv[2], 'start')
const json = path => JSON.parse(readFileSync(path, 'utf8'))
const config = resolve(dir, 'postgres.json')
const keys = resolve(dir, 'invites.secret')
if (!existsSync(config)) {
  const admin = json(process.env.DIARY_TEST_OWNER)
  const app = json(process.env.DIARY_TEST_CONFIG)
  for (const c of [admin, app]) {
    assert.equal(c.host, '127.0.0.1')
    assert.equal(c.database, 'diary_test')
    assert.equal(Number(c.port), 55438)
  }
  assert.notEqual(admin.user, app.user)
  mkdirSync(dir)
  const database = 'diary_stage_' + randomBytes(8).toString('hex')
  const role = pg.escapeIdentifier(app.user)
  const control = new pg.Client(admin)
  await control.connect()
  try {
    await control.query('CREATE DATABASE ' + database)
    await control.query('REVOKE ALL ON DATABASE ' + database + ' FROM PUBLIC')
    await control.query('GRANT CONNECT ON DATABASE ' + database + ' TO ' + role)
  } finally { await control.end() }
  const db = new pg.Client({...admin, database})
  await db.connect()
  try {
    await db.query(readFileSync('server/database/postgres.sql', 'utf8'))
    await db.query('GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO ' + role)
    await db.query('GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA public TO ' + role)
  } finally { await db.end() }
  const invites = ['stage_a','stage_b','stage_c','stage_d'].map(name => ({name,key:randomBytes(24).toString('base64url')}))
  writeFileSync(keys, JSON.stringify(invites,null,2), {flag:'wx',mode:0o600})
  writeFileSync(config, JSON.stringify({...app,database}), {flag:'wx',mode:0o600})
}
const current = json(config)
assert.match(current.database, /^diary_stage_[a-f0-9]{16}$/)
assert.equal(current.host, '127.0.0.1')
assert.equal(Number(current.port), 55438)
Object.assign(process.env, {
  HOST:'127.0.0.1', PORT:'8443', PUBLIC_ORIGIN:origin, DATA_DIR:dir, DIARY_PG_CONFIG:config,
  DIARY_BETA_INVITES:json(keys).map(({name,key}) => createHash('sha256').update(name+':'+key).digest('hex')).join(','),
})
await import('../server/start.ts')
