import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { adminServer } from '../admin/server.ts'
import { issue } from '../admin/access.ts'
import { postgresOnline } from './postgresOnline.mjs'
import { createPairService } from '../server/pair.ts'
import { wallet, initial } from '../src/game.ts'

process.env.DIARY_TEST_OWNER = resolve('.diary/diary_test-owner.json')
process.env.DIARY_TEST_CONFIG = resolve('.diary/diary_test.json')
const dir = mkdtempSync(join(tmpdir(), 'trip-content-'))
const audit = join(dir, 'audit')
const fixture = await postgresOnline(dir)
const config = JSON.parse(readFileSync(join(dir, 'postgres.json'), 'utf8'))
assert.match(config.database, /^diary_e2e_[a-f0-9]{16}$/)
const origin = 'http://127.0.0.1:4334'
const server = adminServer(audit, () => ({ root: dir, origin, config: () => config }))
const app = spawn(process.execPath, ['--experimental-strip-types', 'server/start.ts'], {
  env: {
    ...process.env,
    DATA_DIR: dir,
    PORT: '4334',
    HOST: '127.0.0.1',
    PUBLIC_ORIGIN: '',
    DIARY_PG_CONFIG: '',
  },
  windowsHide: true,
  stdio: ['ignore', 'pipe', 'inherit'],
})
let browser, service
try {
  assert.ok(await Promise.race([once(app.stdout, 'data'), once(app, 'exit').then(() => false)]))
  server.listen(0, '127.0.0.3')
  await once(server, 'listening')
  browser = await chromium.launch({
    channel: 'chrome',
    args: ['--enable-unsafe-swiftshader', '--disable-renderer-backgrounding'],
  })
  const p = await browser.newPage({ viewport: { width: 1360, height: 900 } })
  const g = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  const errors = []
  for (const page of [p, g]) {
    page.on('pageerror', (e) => errors.push(e.message))
    page.setDefaultTimeout(15000)
  }
  const button = (name, page = p) => page.getByRole('button', { name, exact: true })
  const edition = async () => (await fetch(origin + '/api/content')).json()
  await p.goto('http://127.0.0.3:' + server.address().port)
  await p.getByLabel('일회용 코드').fill(issue(audit, 'admin'))
  await button('로그인').click()
  await button('콘텐츠 관리').click()
  await p
    .getByLabel(/상품명/)
    .first()
    .fill('테스트 베레모')
  await p
    .getByLabel(/별 조각 가격/)
    .first()
    .fill('70')
  let warned = false
  p.once('dialog', async (dialog) => {
    warned = true
    await dialog.dismiss()
  })
  await button('새로고침').click()
  assert.ok(warned)
  assert.equal(
    await p
      .getByLabel(/상품명/)
      .first()
      .inputValue(),
    '테스트 베레모',
  )
  for (const width of [1360, 390]) {
    await p.setViewportSize({ width, height: 900 })
    await p.screenshot({ path: '.artifacts/p1-' + width + '.png' })
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  await button('미리보기 · 2건').click()
  assert.equal((await edition()).version, 0)
  async function apply(n) {
    await p.locator('.cms input').fill('개발 앱 적용')
    await button('확인 후 적용').click()
    await p.getByText('개발 앱 · 버전 ' + n).waitFor()
    const value = await edition()
    assert.equal(value.version, n)
    assert.ok(!('actor' in value))
  }
  let locked = false
  await p.route('**/api/publish', async (route) => {
    locked = await p.getByLabel('조회 환경').isDisabled()
    await route.continue()
  })
  await apply(1)
  assert.ok(locked)
  async function shop(name, price) {
    await g.goto(origin + '/#travel')
    await g.reload()
    await g.waitForSelector('[data-renderer=paper]')
    await button((await button('전체 메뉴', g).isVisible()) ? '전체 메뉴' : '교감하기', g).click()
    await button('별빛 잡화점', g).click()
    await button(name, g).click()
    await button('별 조각 ' + price + '개로 구매', g).waitFor()
  }
  await shop('테스트 베레모', 70)
  service = createPairService(join(dir, 'pair.sqlite'), { postgres: config })
  const token = service.execute({ action: 'create', role: 0 }).token
  const sync = () => service.execute({ action: 'sync', token })
  service.execute({ action: 'sync', token, wallet: wallet({ ...initial(Date.now()), stars: 200 }) })
  const buy = (contentVersion) => service.execute({ action: 'buy', token, item: 'beret', contentVersion })
  assert.throws(() => buy(0), /새로고침/)
  assert.equal(buy(1).purchaseOffset, 20)
  assert.equal(buy(1).purchaseOffset, 20)
  await p
    .getByLabel(/상품명/)
    .first()
    .fill('복원 전 초안')
  await button('변경 이력').click()
  await button('버전 0 복원 미리보기').click()
  await button('편집으로').click()
  assert.equal(
    await p
      .getByLabel(/상품명/)
      .first()
      .inputValue(),
    '복원 전 초안',
  )
  await button('변경 취소').click()
  await button('변경 이력').click()
  await button('버전 0 복원 미리보기').click()
  await apply(2)
  assert.equal(sync().purchaseOffset, 20)
  assert.equal(sync().wallet.earned, 200)
  await shop('딸기별 베레모', 50)
  const user = await browser.newPage({ viewport: { width: 390, height: 844 } })
  user.setDefaultTimeout(12000)
  const signup = await user.request.post(origin + '/api/account', {
    headers: { origin },
    data: { action: 'register', name: 'supporter', password: 'test-password-only' },
  })
  assert.equal(signup.status(), 200)
  const privateSave = await user.request.post(origin + '/api/space', {
    headers: { origin },
    data: {
      action: 'writePrivateEntry',
      entry: { kind: '일기', time: '', day: '2026.12.15', text: '개인 일기 비공개', id: 'abc' },
    },
  })
  assert.equal(privateSave.status(), 200)
  await user.goto(origin + '/#travel')
  await button('전체 메뉴', user).click()
  await button('커플 공간', user).click()
  await user.getByText('고객 문의 및 답변').click()
  await user.getByLabel('문의 내용').fill('복원은 어떻게 하나요?')
  await button('문의 보내기', user).click()
  await user.getByText('답변 대기 중').waitFor()
  await button('고객 문의').click()
  await p.getByText('복원은 어떻게 하나요?').waitFor()
  const id = await p.evaluate(
    async () =>
      (
        await (
          await fetch('/api/view', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ page: 'support', target: 'dev' }),
          })
        ).json()
      ).db.rows[0].id,
  )
  await p.getByLabel('문의 답변').fill('복원 안내입니다.')
  await button('새로고침').click()
  await p.locator('main[aria-busy=false]').waitFor()
  assert.equal(await p.getByLabel('문의 답변').inputValue(), '복원 안내입니다.')
  p.once('dialog', (dialog) => dialog.accept())
  await button('답변 등록').click()
  await p.getByText(/답변 완료/).waitFor()
  const duplicate = await p.evaluate(
    async (id) =>
      (
        await fetch('/api/reply', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ target: 'dev', id, message: '재등록' }),
        })
      ).status,
    id,
  )
  assert.equal(duplicate, 409)
  await button('답변 새로고침', user).click()
  await user.getByText('답변 · 복원 안내입니다.').waitFor()
  await button('활동과 비용').click()
  await p.getByText('오늘 활동 1명').waitFor()
  await p.getByText(/일기 저장 · 100\.0%/).waitFor()
  assert.ok(!(await p.locator('main').innerText()).includes('개인 일기 비공개'))
  await p.getByText(/답변 완료 1건/).waitFor()
  await button('오류와 작업 이력').click()
  await p.locator('details').filter({ hasText: 'wear.beret.price' }).first().locator('summary').click()
  await p
    .getByText(/wear.beret.price/)
    .first()
    .waitFor()
  assert.ok(!(await p.locator('main').innerText()).includes('복원 안내입니다.'))
  console.log('support request, reply, activity and audit passed')
  assert.deepEqual(errors, [])
  console.log('Admin preview, publish, shop, PostgreSQL pricing and rollback passed')
} finally {
  service?.close()
  await browser?.close()
  server.close()
  if (app.exitCode === null) {
    const done = once(app, 'exit')
    app.kill()
    await done
  }
  await fixture.close()
  rmSync(dir, { recursive: true, force: true, maxRetries: 5 })
}
