import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { renameSync, mkdtempSync, readFileSync, rmSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright-core'
import pg from 'pg'
import { adminServer } from '../admin/server.ts'
import { issue } from '../admin/access.ts'
import { readDb } from '../admin/status.ts'
import { postgresOnline } from './postgresOnline.mjs'
import { activityStore } from '../server/activity.ts'
import { record } from '../server/operationLog.ts'

process.env.DIARY_TEST_OWNER = resolve('.diary/diary_test-owner.json')
process.env.DIARY_TEST_CONFIG = resolve('.diary/diary_test.json')
const dir = mkdtempSync(join(tmpdir(), 'trip-admin-browser-'))
const audit = join(dir, 'audit')
const fixture = await postgresOnline(dir)
const config = JSON.parse(readFileSync(join(dir, 'postgres.json'), 'utf8'))
assert.match(config.database, /^diary_e2e_[a-f0-9]{16}$/)
const db = new pg.Client(config)
const app = createServer((req, res) => res.end('{"user":null}'))
const server = adminServer(audit, (target) => ({
  root: dir,
  origin: 'http://127.0.0.1:' + app.address().port,
  config() {
    if (target === 'local') throw Error('simulated outage')
    return config
  },
}))
let browser
try {
  await db.connect()
  await db.query(`INSERT INTO rooms(id,first,second,invite,role,stage) VALUES ('private-room','member-a','member-b','secret-code',0,0),('waiting-room','member-c',null,null,1,0);
    INSERT INTO accounts(id,name,password,recovery,member,created_at)
    SELECT 'private-id-'||n,'hidden-name-'||n,'secret-password','secret-recovery', CASE n WHEN 1 THEN 'member-a' WHEN 2 THEN 'member-b' WHEN 3 THEN 'member-c' END, 1700000000000-n FROM generate_series(1,21) n;
    INSERT INTO entries(id,room,kind,image,text,reply) VALUES('hidden-id','private-room','사진','file:private-photo.webp','secret-diary','secret-reply')`)
  assert.equal((await readDb(config, 'summary', 0)).stats.members, 21)
  await db.query(`INSERT INTO daily_answers(room,day,role,prompt,answer)
    SELECT room,((now() AT TIME ZONE 'Asia/Seoul')::date-days)::text,n,'unused','private-answer'
    FROM (VALUES ('a',10),('a',3),('b',9),('c',1)) AS pairs(room,days) CROSS JOIN generate_series(0,1) n;
    INSERT INTO wardrobes VALUES ('a',0,200,1,0)`)
  await db.query("UPDATE accounts SET created_at=$1,last_login_at=$1 WHERE id='private-id-1'", [Date.now()])
  const store = activityStore(dir)
  store.add(200, 'test-user', 'diary')
  store.add(200, 'test-user', 'photo')
  store.add(503)
  store.close()
  await db.query(`INSERT INTO support_tickets(id,account,message,created) VALUES
    ('11111111-1111-1111-1111-111111111111','private-id-1','첫 문의',100),
    ('22222222-2222-2222-2222-222222222222','private-id-2','두번째 문의',101)`)
  const { metrics } = await readDb(config, 'metrics', 0)
  assert.deepEqual(metrics.week, { joined: 1, logins: 1, gifts: 0 })
  assert.deepEqual(metrics.retention, { eligible: 2, retained: 1 })
  assert.equal(metrics.service.connected, 2)
  assert.equal(metrics.service.meanMinutes, null)
  assert.equal(metrics.activity.length, 7)
  assert.equal(metrics.activity.at(-2).pairs, 1)
  assert.equal(metrics.demand[0].key, 'wear.beret')
  assert.ok(!JSON.stringify(metrics).includes('private-answer'))
  mkdirSync(join(dir, 'uploads'))
  writeFileSync(join(dir, 'uploads/private-photo.webp'), 'fake-image')
  mkdirSync(join(dir, 'backups/postgres-demo'), { recursive: true })
  writeFileSync(join(dir, 'backups/postgres-demo/pair.dump'), 'demo')
  record(join(dir, 'operations'), 'apiError', 'app', 'pair', 503)
  app.listen(0, '127.0.0.1')
  await once(app, 'listening')
  server.listen(0, '127.0.0.3')
  await once(server, 'listening')
  const url = 'http://127.0.0.3:' + server.address().port
  browser = await chromium.launch({ channel: 'chrome' })
  for (const role of ['admin', 'viewer']) {
    const p = await browser.newPage({
      viewport: role === 'admin' ? { width: 1360, height: 900 } : { width: 390, height: 844 },
    })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    const button = (name) => p.getByRole('button', { name, exact: true })
    const shot = (name) => p.screenshot({ path: '.artifacts/admin-' + name + '.png', fullPage: true })
    await p.goto(url)
    await p.getByLabel('일회용 코드').fill(issue(audit, role))
    await button('로그인').click()
    await p.locator('.metrics strong').first().waitFor()
    assert.deepEqual(await p.locator('.metrics strong').allTextContents(), ['21', '1', '1', '1'])
    await p.evaluate(() => document.fonts.ready)
    assert.ok(await p.evaluate(() => document.body.scrollWidth <= innerWidth))
    await shot(role)
    if (role === 'admin') {
      await button('활동과 비용').click()
      await p.getByText('50%', { exact: true }).waitFor()
      await p.getByLabel('월 고정비').fill('10000')
      await p.getByLabel('월 저장 비용').fill('0')
      await p.getByText(/월 예상 10,000원/).waitFor()
      await shot('metrics')
      await p.setViewportSize({ width: 390, height: 844 })
      await shot('metrics-mobile')
      assert.ok(await p.evaluate(() => document.body.scrollWidth <= innerWidth))
      await p.setViewportSize({ width: 1360, height: 900 })
      const result = p.waitForResponse((r) => r.url() === url + '/api/view')
      await button('회원').click()
      const payload = await (await result).text()
      assert.doesNotMatch(payload, /private-|hidden-|secret-|member-[abc]|postgres.json|password|recovery/)
      await p.locator('tbody tr:nth-child(20)').waitFor()
      await button('다음').click()
      await p.waitForFunction(() => document.querySelectorAll('tbody tr').length === 1)
      await button('커플 연결').click()
      await p.getByText('초대 대기', { exact: true }).waitFor()
      assert.equal(await p.locator('tbody tr').count(), 2)
      await button('고객 문의').click()
      const tickets = p.locator('.tickets article')
      await tickets.nth(0).locator('textarea').fill('등록할 답변')
      await tickets.nth(1).locator('textarea').fill('다른 초안')
      p.once('dialog', (d) => d.accept())
      const auditFile = join(audit, 'events.jsonl')
      renameSync(auditFile, auditFile + '.saved')
      mkdirSync(auditFile)
      await tickets.first().locator('button').click()
      await p.getByText(/작업 이력 기록 대기 중/).waitFor()
      rmSync(auditFile, { recursive: true })
      renameSync(auditFile + '.saved', auditFile)
      await p.getByText('답변 · 등록할 답변').waitFor()
      assert.equal(await p.getByLabel('문의 답변').inputValue(), '다른 초안')
      await p.getByLabel('조회 환경').selectOption('local')
      await p.getByText(/문의 조회 실패/).waitFor()
      await p.getByLabel('조회 환경').selectOption('dev')
      await p.getByLabel('문의 답변').waitFor()
      assert.equal(await p.getByLabel('문의 답변').inputValue(), '다른 초안')
      await p.getByLabel('문의 답변').fill('')
      await button('오류와 작업 이력').click()
      await p.getByText('API 오류', { exact: true }).waitFor()
      await p.getByText('로그인', { exact: true }).first().waitFor()
    } else assert.equal(await button('회원').count(), 0)
    await button('사진과 백업').click()
    await p.getByText('파일 있음', { exact: true }).waitFor()
    await button('운영 현황').click()
    await p.locator('.metrics').waitFor()
    await p.getByLabel('조회 환경').selectOption('local')
    await p.getByText('조회 실패', { exact: true }).first().waitFor()
    assert.equal(await p.locator('.metrics strong').first().innerText(), '—')
    await p.getByText(/자동 점검.*DB 연결 실패/).waitFor()
    await button('로그아웃').click()
    await p.getByLabel('일회용 코드').waitFor()
    await p.reload()
    await p.getByLabel('일회용 코드').waitFor()
    assert.deepEqual(errors, [])
    await p.close()
    console.log(role, 'dashboard, permissions, storage, outage and logout passed')
  }
  assert.equal((await db.query('select count(*) from accounts')).rows[0].count, '21')
} finally {
  await browser?.close()
  app.close()
  server.close()
  await db.end()
  await fixture.close()
  rmSync(dir, { recursive: true, force: true })
}
