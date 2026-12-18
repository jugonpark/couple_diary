import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
process.env.DIARY_TEST = '1'
const dir = '.artifacts/mobile/'
await mkdir(dir, { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 4374, strictPort: true } })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const page = async () => {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
    p.setDefaultTimeout(12000)
    await p.clock.setFixedTime(new Date().setHours(14, 0, 0, 0))
    await p.goto(server.resolvedUrls.local[0])
    await p.waitForSelector('.book-title')
    return p
  }
  const a = await page()
  const key = async (p, name) => p.getByRole('button', { name, exact: true }).click()
  const snap = async (n) => {
    await a.waitForTimeout(450)
    await a.screenshot({ path: dir + 'book-' + n + '.png' })
  }
  await key(a, '우리')
  await a.getByLabel('1번째 닉네임').fill('곰이')
  await a.getByLabel('2번째 닉네임').fill('라쿤이')
  await key(a, '이름 저장')
  await a.getByText('이름을 저장했어요.').waitFor()
  await a.reload()
  await a.locator('.book-title').filter({ hasText: '곰이' }).waitFor()
  await snap('solo')
  await key(a, '우리집')
  assert.ok(await a.locator('.book-tools').isHidden())
  await key(a, '산책 모드 끝내기')
  const b = await page()
  const call = (p, action, opts = {}) =>
    p.evaluate(
      async ([action, opts]) => {
        const res = await fetch('/api/pair', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, token: localStorage.getItem('our-trip-pair'), ...opts }),
        })
        const data = await res.json()
        if (!res.ok) throw Error(data.error)
        if (data.token) localStorage.setItem('our-trip-pair', data.token)
        return data
      },
      [action, opts],
    )
  await call(a, 'create', { role: 0 })
  await call(b, 'join', { code: (await call(a, 'sync')).invite })
  await Promise.all([a.reload(), b.reload()])
  await a.waitForSelector('.book-title [data-online=true]')
  await key(a, '우리')
  await a.getByLabel('내 닉네임').fill('   ')
  assert.ok(await a.getByRole('button', { name: '이름 저장' }).isDisabled())
  await a.getByLabel('내 닉네임').fill('별이')
  await key(a, '이름 저장')
  await b.locator('.book-title').filter({ hasText: '별이' }).waitFor()
  assert.equal((await call(b, 'sync')).profiles[1].nickname, '라쿤')
  await snap('profile')
  await key(a, '접기')
  await a.locator('.book-tabs button').nth(1).click()
  await snap('today')
  await key(a, '접기')
  await key(b, '짝꿍과 대화')
  const input = b.locator('.life-talk input')
  await input.fill('오늘 밤, 같이 별 보러 갈까?')
  await input.press('Enter')
  await a.waitForSelector('.book-note[data-letter=true]')
  await snap('home')
  await a.setViewportSize({ width: 320, height: 640 })
  await snap('small')
  console.log('PASS')
} finally {
  await browser.close()
  await server.close()
}
