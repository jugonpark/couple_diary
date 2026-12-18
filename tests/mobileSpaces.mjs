import { audit } from './mobileAudit.mjs'
import { loseReply } from './lostResponse.mjs'
import { preview, createServer } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
process.env.DIARY_TEST = '1'
await mkdir('.artifacts/mobile', { recursive: true })
const server = process.env.MOBILE_DEV
  ? await (await createServer({ server: { host: '127.0.0.1', port: 4371, strictPort: true } })).listen()
  : await preview({ preview: { host: '127.0.0.1', port: 4371, strictPort: true } })
const url = server.resolvedUrls.local[0]
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader', '--disable-background-timer-throttling'],
})
const errors = []
async function inspect(p, k, scope) {
  const result = await audit(p, k, scope)
  console.log(result)
  if (!result.count || result.problems.length) errors.push(result)
}
try {
  const newPage = async () => {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
    p.setDefaultTimeout(15000)
    p.on('pageerror', (e) => errors.push(e.message))
    await p.clock.setFixedTime(new Date().setHours(23, 0, 0, 0))
    await p.goto(url)
    await p.waitForSelector('.space-top')
    return p
  }
  const a = await newPage(),
    b = await newPage()
  async function shot(p, k) {
    await p.waitForTimeout(400)
    await p.screenshot({ path: '.artifacts/mobile/' + k + '.png' })
    const report = await p.evaluate(() => {
      const top = document.querySelector('.space-top').getBoundingClientRect(),
        dock = document.querySelector('.space-dock').getBoundingClientRect()
      if (top.height !== 64 || dock.height !== 74 || top.left !== 16 || dock.right !== 374)
        throw Error('bar metrics')
      for (const e of document.querySelectorAll('.space-top button,.space-dock button')) {
        const s = getComputedStyle(e),
          icon = e.querySelector('svg'),
          isIcon = e.matches('.m-icon'),
          primary = e.matches('.m-primary')
        if (isIcon && e.offsetWidth !== 44) throw Error('icon width')
        if (
          !isIcon &&
          (s.fontSize !== (primary ? '15px' : '14px') ||
            s.fontWeight !== (primary ? '800' : '700') ||
            s.paddingLeft !== (primary ? '18px' : '14px') ||
            s.gap !== (primary ? '8px' : '6px'))
        )
          throw Error('typography ' + e.innerText)
        if (icon && icon.getBoundingClientRect().width !== (isIcon || primary ? 20 : 18))
          throw Error('icon size ' + e.innerText)
      }

      const buttons = [...document.querySelectorAll('button')].filter(
        (e) =>
          e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
          (!document.querySelector('dialog[open]') || e.closest('dialog[open]')),
      )
      const bad = []
      for (const e of buttons) {
        const r = e.getBoundingClientRect(),
          id = e.ariaLabel || e.innerText
        const expected = e.matches('.m-primary') ? 48 : 44
        if (
          (e.closest('.characters') ? r.height < 44 : r.height !== expected) ||
          r.width < 44 ||
          r.left < 0 ||
          r.right > 390 ||
          !e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
        )
          bad.push([id, r.width, r.height, r.x, r.y])
      }
      return { count: buttons.length, primary: buttons.filter((e) => e.matches('.m-primary')).length, bad }
    })
    console.log(k, report)
    assert.deepEqual(report.bad, [])
    assert.equal(report.primary, 1)
    if (k !== 'day') {
      const ink = ['yard', 'park', 'river', 'beach'].includes(k) ? 'rgb(22, 56, 47)' : 'rgb(43, 27, 38)'
      assert.equal(
        await p.locator('.space-dock .m-primary').evaluate((el) => getComputedStyle(el).color),
        ink,
      )
    }
    await inspect(p, k)
    if (await p.locator('.quest-key').count()) {
      const bad = await p.locator('.quest-key').evaluate((el) => {
        const b = el.getBoundingClientRect(),
          s = document.querySelector('.star-key')?.getBoundingClientRect()
        return s ? b.right > s.left : false
      })
      assert.equal(bad, false)
    }
  }
  const btn = (p, name) => p.getByRole('button', { name, exact: true })
  const tap = async (p, name) => btn(p, name).click()
  const request = async (p, action, fields = {}) =>
    p.evaluate(
      async ({ action, fields }) => {
        const r = await fetch('/api/pair', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: localStorage.getItem('our-trip-pair'), action, ...fields }),
        })
        const data = await r.json()
        if (!r.ok) throw Error(data.error)
        if (data.token) localStorage.setItem('our-trip-pair', data.token)
        return data
      },
      { action, fields },
    )
  await request(a, 'create', { role: 0 })
  await request(b, 'join', { code: (await request(a, 'sync')).invite })
  await Promise.all([a.reload(), b.reload()])
  await btn(a, '집 앞으로 외출').waitFor()
  await a.waitForSelector('.explorer-key .partner-dot[data-online=true]')
  await shot(a, 'home')
  await tap(a, '짝꿍과 대화')
  const chat = 'dialog[aria-label="우리 대화"]'
  await a.locator(chat + ' input').fill('오늘 바다 보러 갈까?')
  await tap(a, '보내기')
  await b.locator('.couple-key .chat-unread').filter({ hasText: '1' }).waitFor()
  await inspect(b, 'unread')
  await tap(b, '짝꿍과 대화')
  await b
    .locator(chat + ' [role=log]')
    .getByText('오늘 바다 보러 갈까?')
    .waitFor()
  await b.locator('.couple-key .chat-unread').waitFor({ state: 'detached' })
  await b.locator(chat + ' input').fill('좋아! 소라 같이 찾자 ♥')
  await tap(b, '보내기')
  await a
    .locator(chat + ' [role=log]')
    .getByText('좋아! 소라 같이 찾자 ♥')
    .waitFor()
  await a.waitForTimeout(400)
  await a.screenshot({ path: '.artifacts/mobile/chat.png' })
  await inspect(a, 'chat', chat + ' .space-sheet')
  await a.setViewportSize({ width: 390, height: 430 })
  await a.locator(chat + ' input').focus()
  await a.waitForTimeout(400)
  const input = await a.locator(chat + ' input').boundingBox()
  assert.ok(input.y >= 0 && input.y + input.height <= 430)
  await a.setViewportSize({ width: 390, height: 844 })
  await tap(a, '접기')
  await tap(b, '접기')
  await tap(a, '집 꾸미기')
  await tap(a, '사진 액자 · 기념품 선반')
  await tap(a, '기념품 선반')
  await a.waitForSelector('.exhibit .cozy-note')
  await a.waitForTimeout(450)
  assert.ok((await a.locator('.sheet-friends').boundingBox()).y >= 0)
  assert.ok(await a.locator('.space-sheet').evaluate((el) => el.scrollWidth <= el.clientWidth))
  await a.screenshot({ path: '.artifacts/mobile/empty-shelf.png' })
  await tap(a, '접기')
  await tap(a, '소포함')
  await a.waitForSelector('dialog[aria-label="소포함"]')
  await tap(a, '닫기')
  await tap(a, '오늘')
  await a.waitForSelector('.journey-list')
  await tap(a, '접기')
  await tap(a, '내 프로필과 상태')
  await a.waitForTimeout(400)
  await a.screenshot({ path: '.artifacts/mobile/mood.png' })
  await tap(a, '보고 싶어')
  await tap(b, '내 프로필과 상태')
  await b.locator('.space-sheet').filter({ hasText: '보고 싶어' }).waitFor()
  await tap(b, '접기')
  await tap(a, '전체 메뉴')
  await a.waitForSelector('#trip-menu:popover-open')
  await tap(a, '메뉴 닫기')
  await tap(a, '집 꾸미기')
  await tap(a, '가구 배치 · 벽지 · 상점')
  await a.waitForSelector('[data-mode=edit]')
  await tap(a, '생활로')
  await tap(a, '내 다이어리')
  await a.waitForSelector('dialog[aria-label="다이어리"]')
  assert.equal((await a.locator('.modal-heading button').boundingBox()).height, 44)
  await a.waitForTimeout(500)
  await a.screenshot({ path: '.artifacts/mobile/diary.png' })
  await inspect(a, 'diary', 'dialog[aria-label="다이어리"]')
  await a.locator('dialog[aria-label="다이어리"]').evaluate((el) => (el.scrollTop = el.scrollHeight))
  await a.waitForTimeout(450)
  await a.screenshot({ path: '.artifacts/mobile/calendar.png' })
  assert.ok(
    await a.locator('.notebook .month').evaluate((el) => el.getBoundingClientRect().bottom <= innerHeight),
  )
  await inspect(a, 'calendar', '.notebook .month')
  await tap(a, '닫기')
  await tap(a, '집 앞으로 외출')
  await btn(a, '마당 꾸미기').waitFor()
  assert.equal(await btn(a, '상대 공간 방문').isDisabled(), true)
  await a.waitForTimeout(2200)
  await shot(a, 'yard')
  await tap(a, '마당 꾸미기')
  await tap(a, '나무 벤치')
  await a.waitForSelector('.space-sheet button[aria-pressed=true]:has-text("나무 벤치")')
  await tap(a, '90° 회전')
  await a.locator('.yard-map').click({ position: { x: 218, y: 63 } })
  await a.getByText(/나무 벤치 · 90°/).waitFor()
  await a.waitForTimeout(400)
  await a.screenshot({ path: '.artifacts/mobile/yard-editor.png' })
  await tap(a, '접기')
  await tap(a, '내 집으로')
  await tap(a, '집 앞으로 외출')
  await tap(b, '집 꾸미기')
  await tap(b, '내 집 공개하기')
  await tap(b, '접기')
  await tap(a, '상대 공간 방문')
  await a.waitForSelector('[data-space=partner-home]')
  assert.equal(await btn(a, '내 다이어리').count(), 0)
  assert.equal(await btn(a, '집 꾸미기').count(), 0)
  await a.waitForTimeout(1900)
  await shot(a, 'guest')
  assert.equal(await btn(a, '짝꿍과 대화').count(), 0)
  await a.getByText('편집 불가', { exact: true }).waitFor()
  await tap(a, '편지와 선물 남기기')
  await a.getByLabel('편지 내용').fill('오늘도 보고 싶어')
  await tap(a, '별빛 쿠키')
  await a.waitForTimeout(400)
  await a.screenshot({ path: '.artifacts/mobile/mail.png' })
  const checkMail = await loseReply(a,data=>data.space?.kind==='mail')
  await tap(a, '편지 보내기')
  await a.getByText(/우편함에 넣었어요/).waitFor()
  await checkMail()
  await tap(a, '접기')
  await tap(a, '인사 남기기')
  await btn(a, '인사 완료').waitFor()
  await tap(a, '내 집으로 돌아가기')
  await btn(a, '집 앞으로 외출').waitFor()
  assert.ok((await request(b, 'sync')).spaces.greeting)
  await tap(a, '집 꾸미기')
  await tap(a, '둘만의 집으로')
  await a.locator('.space-name').filter({ hasText: '둘만의 집' }).waitFor()
  await tap(a, '집 앞으로 외출')
  await tap(a, '상대 공간 방문')
  await a.waitForSelector('[data-space=partner-home]')
  await b.locator('.mail-count').filter({ hasText: '2' }).waitFor()
  await shot(b, 'arrival')
  await tap(b, '받은 편지')
  await b.getByText('오늘도 보고 싶어').waitFor()
  await b.waitForTimeout(400)
  await b.screenshot({ path: '.artifacts/mobile/inbox.png' })
  await tap(b, '접기')
  await tap(b, '집 꾸미기')
  assert.equal(await b.locator('.mail-count').count(), 0)
  await tap(b, '공개 취소')
  await tap(b, '접기')
  await btn(a, '집 앞으로 외출').waitFor()
  await a.locator('.space-name').filter({ hasText: '내 집' }).waitFor()
  const beach = async (p) => {
    await tap(p, '여행 떠나기')
    if (p === a) {
      await tap(p, '공원')
      await p.waitForSelector('main.stage0')
      await shot(p, 'park')
      await tap(p, '한강')
      await p.waitForSelector('main.stage1')
      await shot(p, 'river')
    }
    await tap(p, '바닷가')
    await btn(p, '기념품 내 몫 고르기').waitFor()
  }
  await beach(a)
  await shot(a, 'beach')
  await tap(a, '짝꿍과 대화')
  await a
    .locator(chat + ' [role=log]')
    .getByText('좋아! 소라 같이 찾자 ♥')
    .waitFor()
  await tap(a, '접기')
  await a.waitForSelector('main.stage2')
  await tap(a, '여행 퀘스트')
  await a.locator('.quest-story').filter({ hasText: '등대지기의 보물' }).waitFor()
  await a.waitForTimeout(440)
  await a.screenshot({ path: '.artifacts/mobile/quest.png' })
  await tap(a, '닫기')
  await tap(a, '이동 방향과 주변 행동 선택')
  await a.waitForSelector('#near-travel:popover-open .drive')
  await a.waitForSelector('#near-travel:popover-open .near-actions button')
  await a.locator('#near-travel .walk-hint').waitFor()
  const ring = () =>
    a.locator('[aria-controls=near-travel]').evaluate((el) => getComputedStyle(el).outlineWidth)
  assert.equal(await ring(), '3px')
  await a.screenshot({ path: '.artifacts/mobile/actions.png' })
  await inspect(a, 'actions', '#near-travel')
  await a.keyboard.press('Escape')
  await a.waitForSelector('#near-travel', { state: 'hidden' })
  await tap(a, '기념품 내 몫 고르기')
  await tap(a, '바다유리')
  await a.getByText(/내 몫을 남겼어요/).waitFor()
  await a.waitForTimeout(400)
  await a.screenshot({ path: '.artifacts/mobile/waiting.png' })
  assert.equal((await request(b, 'sync')).stage, 0)
  await a.goto('about:blank')
  await beach(b)
  await tap(b, '기념품 내 몫 고르기')
  await tap(b, '미니 등대')
  await b.getByText('바다유리 등대병', { exact: true }).waitFor()
  await a.goto(url)
  await a.waitForSelector('[data-bottle="바다유리 등대병"]')
  await a.waitForTimeout(1200)
  await a.screenshot({ path: '.artifacts/mobile/finished.png' })
  await tap(a, '집 꾸미기')
  await a.getByText('바다유리 등대병', { exact: true }).waitFor()
  await a.waitForTimeout(400)
  await a.screenshot({ path: '.artifacts/mobile/shelf.png' })
  await tap(a, '접기')
  await a.clock.setFixedTime(new Date().setHours(23, 0, 0, 0))
  await a.reload()
  await a.waitForSelector('main[data-period="night"] .space-top')
  await shot(a, 'night')
  assert.equal(await a.locator('.couple-key .chat-unread').count(), 0)
  assert.equal(
    await a.locator('.space-name small').evaluate((el) => getComputedStyle(el).color),
    'rgb(243, 196, 107)',
  )
  // Tap an actor standing on the front path, using the same orthographic scale as the compact scene.
  const canvas = a.locator('.house-stage canvas')
  const bounds = await canvas.boundingBox()
  const pixel = bounds.width / 12.64
  const target = { x: bounds.width / 2, y: bounds.height / 2 + pixel * 2.7 }
  await canvas.click({ position: target })
  await a.waitForFunction(
    () => Number(document.querySelector('.house-tabs button')?.dataset.location?.split(',')[1]) > 2,
  )
  await a.waitForTimeout(900)
  await canvas.click({ position: { x: target.x, y: target.y - pixel * 0.65 } })
  await a.locator('.happy-line').waitFor({ timeout: 3000 })
  await a.screenshot({ path: '.artifacts/mobile/touch.png' })
  const x = bounds.x + target.x,
    y = bounds.y + target.y - pixel * 0.65
  await a.mouse.move(x, y)
  await a.mouse.down()
  await a.mouse.move(x + 21, y - 3, { steps: 4 })
  await a.mouse.up()
  await a.locator('.happy-line[data-pet=true]').waitFor({ timeout: 3000 })
  assert.equal(
    await a.locator('.room-bubble:has([data-pet])').evaluate((el) => getComputedStyle(el).overflow),
    'visible',
  )
  await a.waitForTimeout(450)
  await a.screenshot({ path: '.artifacts/mobile/pet.png' })
  await a.emulateMedia({ reducedMotion: 'reduce' })
  await tap(a, '내 프로필과 상태')
  assert.equal(
    await a
      .locator('.space-sheet p')
      .first()
      .evaluate((el) => getComputedStyle(el).color),
    'rgb(226, 214, 236)',
  )
  assert.equal(await a.locator('.sheet-wrap').evaluate((el) => getComputedStyle(el).animationName), 'none')
  await a.screenshot({ path: '.artifacts/mobile/night-mood.png' })
  await tap(a, '접기')
  await a.clock.setFixedTime(new Date().setHours(12, 0, 0, 0))
  await a.reload()
  await btn(a, '집 앞으로 외출').waitFor()
  await shot(a, 'day')
  await tap(a, '집 꾸미기')
  await a.getByText('바다유리 등대병', { exact: true }).waitFor()
  await a.screenshot({ path: '.artifacts/mobile/day-shelf.png' })
  assert.deepEqual(errors, [])
  console.log('PASS')
} finally {
  await browser.close()
  await server.close()
}
