import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { mkdir } from 'node:fs/promises'
process.env.DIARY_TEST = '1'
const server = await preview({ preview: { host: '127.0.0.1', port: 4497, strictPort: true } })
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
const p = await b.newPage({ viewport: { width: 390, height: 844 } })
const errors = []
p.on('console', message => {
  if (message.text().includes('Shader Error')) errors.push(message.text())
})
p.on('pageerror', (e) => {
  errors.push(e.message)
  console.log(e.message)
})
p.setDefaultTimeout(35000)
const snap = (name) => p.screenshot({ path: '.artifacts/mobile/d13-' + name + '.png' })
const click = (name) => p.getByRole('button', { name, exact: true }).click()
try {
  await mkdir('.artifacts/mobile', { recursive: true })
  await p.goto(server.resolvedUrls.local[0])
  await p.waitForSelector('.house-tabs [data-motion="nestle"][data-frame*="dialogue"]', { state: 'attached' })
  await p.waitForTimeout(1300)
  await snap('home')
  await p.keyboard.press('ArrowRight')
  await p.waitForFunction(() => !document.querySelector('.house-tabs [data-motion="nestle"]'))
  console.log('home interrupt OK')
  await click('여행 떠나기')
  await click('한강')
  await p.waitForSelector('main.stage1')
  await p.setViewportSize({ width: 1440, height: 900 })
  await click('자동')
  await p.waitForSelector('[data-autonomy="nestle"][data-frame*="dialogue"]', { state: 'attached' })
  await p.waitForTimeout(1200)
  await snap('travel')
  await p.keyboard.down('ArrowDown')
  await p.waitForSelector('[data-pilot="1"][data-motion="walk"]', { state: 'attached' })
  await p.keyboard.up('ArrowDown')
  assert.equal(await p.locator('[data-autonomy="nestle"]').count(), 0)
  console.log('travel interrupt OK')
  await click('메뉴')
  await click('정원')
  await p.waitForSelector('[data-action="nestle"][data-frame*="dialogue"]', { state: 'attached' })
  await p.waitForTimeout(1100)
  await snap('garden')
  await p.keyboard.down('ArrowDown')
  await p.waitForFunction(() => !document.querySelector('[data-action="nestle"]'))
  await p.keyboard.up('ArrowDown')
  console.log('garden interrupt OK')
  assert.deepEqual(errors, [])
} catch (e) {
  await snap('failure')
  console.log(await p.locator('[data-motion]').evaluateAll((bs) => bs.map((b) => ({ ...b.dataset }))))
  throw e
} finally {
  await b.close()
  server.httpServer.close()
}
