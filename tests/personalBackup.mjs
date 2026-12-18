import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { readFile, mkdir } from 'node:fs/promises'
process.env.DIARY_TEST = '1'
await mkdir('.artifacts', { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 4373, strictPort: true } })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
const url = server.resolvedUrls.local[0]
const errors = []
const click = (p, name) => p.getByRole('button', { name, exact: true }).click()
async function page(width) {
  const p = await browser.newPage({ viewport: { width, height: 855 } })
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(20000)
  return p
}
try {
  const a = await page(390)
  await a.goto(url)
  await a.waitForSelector('.space-top')
  await a.evaluate(() => {
    const game = JSON.parse(localStorage.getItem('our-trip-v1'))
    const canvas = document.createElement('canvas')
    canvas.width = 96
    canvas.height = 96
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#ac5261'
    ctx.fillRect(0, 0, 96, 96)
    const item = { id: 'one', day: game.day, kind: '일기', author: 0, text: '한강에서 🌷', time: '' }
    localStorage.setItem(
      'our-trip-notes',
      JSON.stringify([item, { ...item, id: 'two', kind: '약속', time: '15:20', text: '산책 약속' }]),
    )
    game.photos = [
      {
        id: 9,
        day: game.day,
        stage: 1,
        reason: '여행지 도착',
        tasks: [],
        seconds: 0,
        sessions: 1,
        image: canvas.toDataURL('image/webp'),
      },
    ]
    game.stars = 123
    localStorage.setItem('our-trip-v1', JSON.stringify(game))
    sessionStorage.setItem('draft', 'DO-NOT-SHARE')
  })
  await a.reload()
  await click(a, '우리')
  await a.locator('.personal-backup summary').click()
  await a.locator('.personal-backup strong').waitFor()
  await a.locator('.personal-backup').scrollIntoViewIfNeeded()
  await a.screenshot({ path: '.artifacts/p0c-mobile.png' })
  const downloading = a.waitForEvent('download')
  await click(a, '파일 저장')
  const file = await (await downloading).path()
  const raw = await readFile(file, 'utf8')
  assert.doesNotMatch(raw, /DO-NOT-SHARE|stars|wardrobe|basket|password/)
  const b = await page(1280)
  await b.goto(url + '#travel')
  await click(b, '함께하기')
  await b.locator('.personal-backup summary').click()
  const upload = () => b.locator('.personal-backup input[type=file]').setInputFiles(file)
  await upload()
  await b.getByText('추가 3건 · 중복 0건 · 충돌 0건').waitFor()
  await b.locator('.personal-backup').scrollIntoViewIfNeeded()
  await b.screenshot({ path: '.artifacts/p0c-desktop.png' })
  await click(b, '복원 확인')
  await b.getByText('3건을 추가했어요.', { exact: false }).waitFor()
  await upload()
  await b.getByText('추가 0건 · 중복 3건 · 충돌 0건').waitFor()
  await click(b, '내 달력')
  await b.locator('.entries').getByText('한강에서 🌷').waitFor()
  await b.locator('.entries').getByText('산책 약속').waitFor()
  await b
    .locator('.entries img')
    .first()
    .evaluate((img) => img.decode())
  await b.reload()
  await b.getByRole('button', { name: '함께하기', exact: true }).waitFor()
  const result = await b.evaluate(() => {
    const g = JSON.parse(localStorage.getItem('our-trip-v1'))
    return [g.photos.length, g.stars, JSON.parse(localStorage.getItem('our-trip-notes')).entries.length]
  })
  assert.deepEqual(result, [1, 0, 2])
  assert.deepEqual(errors, [])
  console.log(
    'private backup, mobile to desktop, photo decode, duplicate and reload passed',
    Buffer.byteLength(raw),
  )
} catch (e) {
  for (const [i, ctx] of browser.contexts().entries())
    await ctx
      .pages()[0]
      ?.screenshot({ path: '.artifacts/p0c-failure-' + i + '.png' })
      .catch(() => {})
  throw e
} finally {
  await browser.close()
  await server.close()
}
