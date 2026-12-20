import { skies, skySeason, scopeSpot } from '../src/travel/starAtlas.ts'
import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
process.env.DIARY_TEST = '1'
await mkdir('.artifacts/mobile', { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 4397, strictPort: true } })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })

import { createPairService } from '../server/pair.ts'
const s = createPairService(':memory:')
try {
  const call = (token, action = 'sync', opts = {}) => s.execute({ token, action, ...opts })
  const a = call(null, 'create', { role: 0 }).token,
    b = call(null, 'join', { code: call(a).invite }).token
  const clock = Date.now,
    now = clock()
  try {
    for (let i = 11; i >= 0; i--) {
      Date.now = () => now - 86400000 * i
      const answerDay = call(a).daily.today.day
      for (const token of [a, b]) call(token, 'answerDay', { answerDay, answer: '같이 걷자' })
    }
  } finally {
    Date.now = clock
  }
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } })
  p.setDefaultTimeout(15000)
  p.on('pageerror', (e) => console.error(e.message))
  const attach = async (page) =>
    page.route('**/api/pair', async (route) => {
      try {
        await route.fulfill({ json: s.execute(route.request().postDataJSON()) })
      } catch (e) {
        console.error(e.message)
        await route.fulfill({ status: 400, json: { error: e.message } })
      }
    })
  await attach(p)
  await p.addInitScript((t) => localStorage.setItem('our-trip-pair', t), a)
  await p.goto(server.resolvedUrls.local[0])
  const click = (name) => p.getByRole('button', { name, exact: true }).click()
  await p.waitForSelector('.explorer-key [data-online=true]')
  await click('여행 떠나기')
  for (const [i, name] of ['공원', '한강', '바닷가'].entries()) {
    await click(name)
    await p.waitForSelector('main.stage' + i)
    for (let j = 0; j < 25 && !(call(b).rewards.stamps & (1 << i)); j++) await p.waitForTimeout(200)
    assert.ok(call(b).rewards.stamps & (1 << i))
  }
  await click('전체 메뉴')
  await click('포즈 사진')
  await p.waitForSelector('.trip-print img')
  await click('점프')
  await click('풍경까지')
  await p.waitForSelector('.trip-print img')
  await p.screenshot({ path: '.artifacts/mobile/free-photo.png' })
  await click('우리 다이어리에 저장')
  await click('여행 계속하기')
  assert.ok(call(b).entries.some((e) => e.kind === '사진' && e.text.includes('바닷가')))
  await click('내 집으로')
  await click('내 프로필과 상태')
  await p.getByText('커플 퀘스트 · 출석과 해금').click()
  await p.locator('[data-prize=attendance]').click()
  await p.getByText('받음', { exact: true }).first().waitFor()
  assert.ok(call(a).rewards.claimed.attendance)
  await click('입기')
  await p.getByText('벗기', { exact: true }).waitFor()
  assert.ok(call(a).rewards.ribbons[0])
  const snap = (name) => p.screenshot({ path: '.artifacts/mobile/' + name + '.png' })
  await snap('rewards')

  await p.locator('.pass-key').click()
  await p.getByText('3 / 4', { exact: true }).waitFor()
  await click('받기')
  await p.getByText('별 조각 25개를 받았어요.').waitFor()
  await snap('passport')
  await click('등대섬으로 떠나기')
  call(b, 'sync', { beacon: { x: 1, z: 2.3, deck: false } })
  await p.getByText('둘이 함께', { exact: true }).waitFor()
  await p.waitForSelector('.beacon-trip canvas')
  await p.waitForTimeout(1300)
  await snap('island')
  assert.equal(call(b).rewards.stamps & 8, 8)
  await p.keyboard.down('ArrowLeft')
  await p.waitForTimeout(520)
  await p.keyboard.up('ArrowLeft')
  await p.waitForTimeout(600)
  assert.ok(call(b).rewards.companion.x < -1)
  await click('등대로 걷기')
  await click('전망대 오르기')
  call(b, 'sync', { beacon: { x: 1, z: 0.25, deck: true } })
  await p.getByText('둘이 함께', { exact: true }).waitFor()
  await click('별똥별 보기')
  await p.getByText(/황금 유성우가 내려요/).waitFor()
  assert.ok(call(b).rewards.meteor)
  await p.waitForTimeout(600)
  await snap('deck')
  await click('천문 달력')
  const sky = p.locator('.stargaze')
  const pickEvent = async (name) =>
    sky.locator('.event-list button').filter({ hasText: name }).first().click()
  assert.ok(await sky.locator('.event-photo').isDisabled())
  await pickEvent('개기일식')
  await snap('event-eclipse')
  await pickEvent('토성의 충')
  await snap('event-planet')
  await pickEvent('핼리')
  await snap('event-comet')
  const q = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await attach(q)
  q.setDefaultTimeout(25000)
  const press = (name) => q.getByRole('button', { name, exact: true }).click()
  try {
    await q.addInitScript((t) => localStorage.setItem('our-trip-pair', t), b)
    await q.goto(server.resolvedUrls.local[0])
    await q.waitForSelector('.explorer-key [data-online=true]')
    await press('내 프로필과 상태')
    await q.getByText('커플 퀘스트 · 출석과 해금').click()
    await q.locator('.pass-key').click()
    await press('등대섬으로 떠나기')
    await press('등대로 걷기')
    await press('전망대 오르기')
    await press('천문 달력')
    await q.locator('.stargaze h2').filter({ hasText: '핼리' }).waitFor()
    await q
      .locator('.event-list button')
      .filter({ hasText: '개기월식' })
      .filter({ hasText: '2026.03.03' })
      .click()
    await sky.getByText(/짝꿍이 보는/).click()
    await sky.getByText(/지금 둘이 함께/).waitFor()
    await q.getByText(/지금 둘이 함께/).waitFor()
    await snap('event-together')
    await sky.locator('.sky-deck').click()
    await p.locator('.sky-item').filter({ hasText: '개기월식' }).click()
    await p.locator('.sky-item[aria-pressed=true]').waitFor()
    await p.getByLabel('천문 이벤트 미리 알림').selectOption('7')
    assert.ok(
      await p.locator('.sky-book canvas').evaluateAll(
        (nodes) =>
          nodes.length > 1 &&
          nodes.every((n) => {
            const a = n.getBoundingClientRect(),
              b = n.parentElement.getBoundingClientRect()
            return a.left >= b.left && a.top >= b.top && a.bottom <= b.bottom && a.right <= b.right
          }),
      ),
    )
    await snap('sky-book')
    await click('도감 닫기')
    assert.ok(await sky.evaluate((d) => d.scrollWidth <= d.clientWidth))
    await click('둘이 기념사진 찍기')
    await p.waitForSelector('.trip-print img')
    await p.getByLabel('사진 한 줄 기록').fill('우리의 붉은 달')
    await snap('event-print')
    await click('우리 다이어리에 저장')
    await click('여행 계속하기')
    const saved = call(b).entries.find((e) => e.text.includes('우리의 붉은 달'))
    assert.ok(saved.image && saved.text.includes('개기월식') && saved.text.includes('다시보기'))
    await press('전망대로 돌아가기')
    await sky.locator('.event-photo:disabled').waitFor()
  } finally {
    await q.close()
  }
  await click('전망대로 돌아가기')
  call(b, 'sync', { beacon: { x: 1, z: 0.25, deck: true } })
  await click('소원 편지')
  await p.getByLabel('나의 소원').fill('우리 내년에도 이 밤하늘을 보러 오자.')
  await snap('wish-note')
  await click('내 편지 봉인하기')
  await p.getByText(/내 편지를 봉인했어요/).waitFor()
  await p.getByText('짝꿍의 편지를 기다려요').waitFor()
  const sync = () => call(b, 'sync', { beacon: { x: 1, z: 0.25, deck: true } })
  assert.ok(!JSON.stringify(sync()).includes('우리 내년에도'))
  call(b, 'sealWish', { note: '우리 별자리를 찾고 싶어.', wishRound: 1 })
  await click('두 편지 함께 열기')
  await p
    .getByText(/우리 별자리를 찾고 싶어/)
    .first()
    .waitFor()
  await snap('wish-open')
  await p.locator('dialog.trip-keepsake').getByLabel('닫기').click()
  sync()
  await click('포즈 사진')
  await p.waitForSelector('.trip-print img')
  await p.locator('.pose-subject button').nth(2).click()
  await click('인사')
  await p.waitForSelector('.trip-print img')
  await p.getByLabel('사진 한 줄 기록').fill('소원을 나눈 밤')
  await snap('wish-photo')
  assert.equal(
    await p
      .locator('.trip-keepsake')
      .evaluate(
        (d) =>
          d.scrollWidth > d.clientWidth ||
          Array.from(d.querySelectorAll('button')).some((b) => b.offsetHeight < 44),
      ),
    false,
  )
  await click('우리 다이어리에 저장')
  await click('여행 계속하기')
  assert.ok(call(b).entries.some((e) => e.kind === '사진' && e.text.includes('소원을 나눈 밤')))

  const atlas = skies[skySeason(call(a).rewards.day)]
  await click('망원경')
  const lens = p.locator('.watch-lens')
  await lens.waitFor()
  await snap('scope')
  const box = await lens.boundingBox()
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2
  await p.mouse.move(x, y)
  await p.mouse.down()
  await p.mouse.move(x - (67 * box.width) / 340, y + (42 * box.width) / 340, { steps: 5 })
  await p.mouse.up()
  await click('별자리 수집하기')
  await p.getByText('수집 완료 · 다음 별 찾기').waitFor()
  assert.equal(call(b).rewards.discoveries[0].id, atlas[0].id)
  call(b, 'sync', { beacon: { ...scopeSpot, deck: true } })
  call(b, 'discoverStar', { skyAim: atlas[0], starId: atlas[0].id })
  await p.getByText(/함께 발견 1개/).waitFor()
  await snap('scope-found')
  await click('도감 1/6')
  await snap('scope-book')
  await p.locator('.season-switch button[aria-pressed=false]').first().click()
  assert.ok(await p.locator('.atlas-grid button').first().isDisabled())
  await p
    .locator('.season-switch button')
    .filter({ hasText: skySeason(call(a).rewards.day) })
    .click()
  assert.equal(
    await p
      .locator('.sky-watch')
      .evaluate(
        (d) =>
          d.scrollWidth > d.clientWidth ||
          Array.from(d.querySelectorAll('button')).some((b) => b.offsetHeight < 44),
      ),
    false,
  )
  await p.locator('.atlas-grid button').nth(1).click()
  await click('가운데 맞추기')
  await click('별자리 수집하기')
  await click('도감 2/6')
  await click('관측으로')
  await click('전망대로')
  // Direct tap on the eyepiece at 390 x 844, independent of the toolbar.
  await p.mouse.click(95, 313)
  await lens.waitFor()
  await p.setViewportSize({ width: 1440, height: 900 })
  await p.keyboard.press('ArrowRight')
  await click('가운데 맞추기')
  await snap('scope-desktop')
  await click('전망대로')
  await p.waitForTimeout(400)
  await snap('deck-desktop')
  await click('해변')
  await p.waitForTimeout(650)
  await snap('beacon-desktop')
  await p.setViewportSize({ width: 390, height: 844 })
  await click('별자리')
  for (const light of [0, 2, 4]) {
    await p.locator('.constellation button').nth(light).click()
    await p
      .locator('.constellation button[data-lit=true]')
      .nth(light / 2)
      .waitFor()
  }
  for (const light of [1, 3, 5]) call(b, 'lightStar', { light })
  await p.getByText('우리만의 별자리가 피었어요').waitFor()
  await snap('stars')
  await p.reload()
  await p.waitForSelector('canvas[data-projection="2026-03-03"]')
  await p.waitForTimeout(900)
  await snap('sky-home')
  await p.locator('.sky-notice').click()
  await p.locator('.sky-book nav button').last().click()
  await p.locator('.sky-item').first().click()
  await p.locator('.sky-item[aria-pressed=true]').waitFor()
  await click('도감 닫기')
  await p.waitForTimeout(500)
  await snap('sky-chart')
  await p.locator('.sky-notice').click()
  assert.equal(await p.getByLabel('천문 이벤트 미리 알림').inputValue(), '7')
  await p.getByLabel('천문 이벤트 미리 알림').selectOption('14')
  await click('끄기')
  await p.waitForSelector('canvas[data-projection=""]')
  assert.equal(call(b).rewards.projection, '')
  await click('도감 닫기')
  await snap('sky-alert')
  await p.setViewportSize({ width: 1440, height: 900 })
  await p.waitForTimeout(800)
  await snap('sky-desktop')
  await p.locator('.sky-desktop').click()
  await click('도감 닫기')
  await p.locator('.store-link').click()
  assert.equal(call(a).rewards.lights, 63)
} finally {
  s.close()
  await browser.close()
  await server.close()
}
