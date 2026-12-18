import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
await mkdir('.artifacts', { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 4279, strictPort: true } })
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text().slice(0, 500))
  })
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(server.resolvedUrls.local[0] + '#travel')
  const shots = []
  for (const [i, location] of ['park', 'river', 'beach'].entries()) {
    await page.waitForSelector('h1')
    await page.evaluate((stage) => {
      const key = 'our-trip-v1'
      const state = JSON.parse(localStorage.getItem(key))
      localStorage.setItem(key, JSON.stringify({ ...state, stage }))
    }, i)
    await page.reload()
    await page.waitForSelector('main.stage' + i)
    await page.waitForFunction(() => document.querySelectorAll('[data-renderer=paper]').length === 2)
    await page.evaluate(() => document.fonts.ready)
    for (const [period, name] of [
      ['day', '낮'],
      ['dusk', '노을'],
      ['night', '밤'],
    ]) {
      for (const label of ['여행 안내', name, '닫기'])
        await page.getByRole('button', { name: label, exact: true }).click()
      await page.waitForSelector('main[data-period=' + period + ']')
      await page.waitForTimeout(460)
      const path = '.artifacts/' + location + '-' + period + '.png'
      const png = await page.screenshot({ path })
      shots.push('<div><img src="data:image/png;base64,' + png.toString('base64') + '"></div>')
      console.log(path)
    }
  }
  assert.deepEqual(errors, [])
  const gallery = await browser.newPage({ viewport: { width: 1350, height: 930 } })
  await gallery.setContent(
    '<style>body{display:grid;grid-template-columns:repeat(3,450px);margin:0}div{width:450px;height:310px;overflow:hidden}img{width:720px;margin:-49px -175px}</style>' +
      shots.join(''),
  )
  await gallery.screenshot({ path: '.artifacts/pastel.png' })
} finally {
  await browser.close()
  server.httpServer.close()
}
