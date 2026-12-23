import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { mkdir } from 'node:fs/promises'

process.env.DIARY_TEST = '1'
await mkdir('.artifacts', { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 4386, strictPort: true } })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype
    const original = gl.isContextLost
    window.worldChecks = 0
    gl.isContextLost = function () {
      if (this.canvas.matches?.('main > canvas')) window.worldChecks++
      return original.call(this)
    }
  })
  await p.goto(server.resolvedUrls.local[0])
  const button = (name) => p.getByRole('button', { name, exact: true })
  await button('집 앞으로 외출').waitFor()
  await p.waitForSelector('[data-renderer=paper]', { state: 'attached' })
  const sample = async () =>
    p.evaluate(async () => {
      const start = window.worldChecks
      for (let n = 0; n < 12; n++) await new Promise(requestAnimationFrame)
      return window.worldChecks - start
    })
  const home = await sample()
  await p.screenshot({ path: '.artifacts/stable-home.png' })
  await button('여행 떠나기').click()
  await button('공원').click()
  await p.waitForSelector('main.stage0')
  const travel = await sample()
  await p.setViewportSize({ width: 1280, height: 800 })
  await p.waitForFunction(() => document.documentElement.scrollWidth <= innerWidth)
  await p.screenshot({ path: '.artifacts/stable-travel.png' })
  const visibility = (hidden) =>
    p.evaluate((hidden) => {
      Object.defineProperty(document, 'hidden', { value: hidden, configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
    }, hidden)
  await visibility(true)
  const hidden = await sample()
  await visibility(false)
  const resumed = await sample()
  console.log('Travel scene context checks over 12 frames', { home, travel, hidden, resumed })
  assert.deepEqual(errors, [])
  assert.equal(home, 0)
  assert.equal(hidden, 0)
  assert.ok(travel > 0 && resumed > 0)
} finally {
  await browser.close()
  await server.close()
}
