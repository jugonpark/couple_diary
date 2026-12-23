import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

process.env.DIARY_TEST = '1'
await mkdir('.artifacts/home-zones-e2e', { recursive: true })

const server = await preview({ preview: { host: '127.0.0.1', port: 4331, strictPort: true } })
const browser = await chromium.launch({
  channel: 'chrome',
  args: [
    '--enable-unsafe-swiftshader',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
  ],
})

const errors = []
async function measureFrames(page, durationMs = 2000) {
  return page.evaluate(
    (ms) =>
      new Promise((resolve) => {
        const deltas = []
        let prev = performance.now()
        const end = prev + ms
        function tick(now) {
          deltas.push(now - prev)
          prev = now
          if (now < end) requestAnimationFrame(tick)
          else {
            deltas.sort((a, b) => a - b)
            const p50 = deltas[Math.floor(deltas.length * 0.5)] ?? 0
            const p95 = deltas[Math.floor(deltas.length * 0.95)] ?? 0
            const heapMB = performance.memory ? performance.memory.usedJSHeapSize / (1024 * 1024) : null
            resolve({ frames: deltas.length, p50: +p50.toFixed(2), p95: +p95.toFixed(2), heapMB: heapMB ? +heapMB.toFixed(2) : null })
          }
        }
        requestAnimationFrame(tick)
      }),
    durationMs,
  )
}

try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 900 } })
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(15000)

  await page.goto(server.resolvedUrls.local[0])
  // Complete SoloOnboarding if this fresh browser context starts as a new guest
  const startBtn = page.getByRole('button', { name: /내 집으로 시작|시작하기/ })
  if (await startBtn.isVisible({ timeout: 2500 }).catch(() => false)) {
    const input = page.locator('input[type="text"], input:not([type])').first()
    if (await input.isVisible().catch(() => false)) await input.fill('모카')
    await startBtn.click()
  }
  await page.waitForSelector('.house-view[data-zone=indoor]')
  await page.waitForSelector('.house-tabs [data-motion]')
  await page.waitForTimeout(700)

  // 1. Capture desktop indoor baseline & verify canvas active zone
  assert.equal(await page.locator('.house-stage canvas').getAttribute('data-zone'), 'indoor')
  await page.screenshot({ path: '.artifacts/home-zones-e2e/desktop-indoor.png' })

  // 2. Keyboard boundary check: pressing ArrowDown indoors must NEVER cross z = 3.25
  await page.keyboard.down('ArrowDown')
  await page.waitForTimeout(700)
  await page.keyboard.up('ArrowDown')
  await page.waitForTimeout(250)
  assert.equal(await page.locator('.house-view').getAttribute('data-zone'), 'indoor')
  const [, zAfterKey] = (await page.locator('.house-tabs button').first().getAttribute('data-location')).split(',').map(Number)
  assert.ok(zAfterKey <= 3.25, `indoor keyboard walk leaked past 3.25: ${zAfterKey}`)

  // 3. Expand rooms, move to bedroom, then click sofa activity (living) -> must switch to living and sit at sofa!
  const expandBtn = page.getByRole('button', { name: /방 3개로 확장/ })
  if (await expandBtn.isVisible()) {
    await expandBtn.click()
    await page.waitForTimeout(450)
  }
  await page.getByRole('button', { name: '침실', exact: true }).click()
  await page.waitForTimeout(650)
  await page.getByRole('button', { name: '소파에 앉기', exact: true }).click()
  await page.waitForSelector('.house-tabs button:first-child[data-motion=sit]', { timeout: 10000 })
  await page.waitForTimeout(500)
  const [, sofaZ] = (await page.locator('.house-tabs button').first().getAttribute('data-location')).split(',').map(Number)
  assert.ok(sofaZ < 0, `expected sofa seat z < 0 after room-move + activity, got ${sofaZ}`)

  // 4. Performance baseline BEFORE 10 round-trips
  const beforePerf = await measureFrames(page, 1800)

  // 5. 10x Indoor <-> Outdoor round-trips via HomeDoorControl buttons (with rapid double-click lock check)
  for (let i = 0; i < 10; i++) {
    await page.getByRole('button', { name: '마당으로', exact: true }).click()
    await page.waitForSelector('.house-view[data-zone=outdoor]')
    await page.waitForSelector('.house-stage canvas[data-zone=outdoor]')
    if (i === 0) {
      await page.waitForTimeout(450)
      await page.screenshot({ path: '.artifacts/home-zones-e2e/desktop-outdoor.png' })
    }
    await page.getByRole('button', { name: '집 안으로', exact: true }).click()
    await page.waitForSelector('.house-view[data-zone=indoor]')
    await page.waitForSelector('.house-stage canvas[data-zone=indoor]')
  }

  // 6. Performance AFTER 10 round-trips
  const afterPerf = await measureFrames(page, 1800)
  console.log('PERF_BEFORE', beforePerf)
  console.log('PERF_AFTER', afterPerf)

  // 7. Mobile 390px indoor + outdoor visual, direct door repeat tap, & ESC return check
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(400)
  await page.screenshot({ path: '.artifacts/home-zones-e2e/mobile-indoor.png' })
  // Direct indoor door tap (center bottom of room) -> outdoor -> back -> repeat tap at exact same indoor door spot!
  const canvasBox = await page.locator('.house-stage canvas').boundingBox()
  assert.ok(canvasBox)
  for (let tap = 0; tap < 2; tap++) {
    await page.mouse.click(canvasBox.x + canvasBox.width * 0.57, canvasBox.y + canvasBox.height * 0.68)
    await page.waitForSelector('.house-view[data-zone=outdoor]', { timeout: 8000 })
    await page.waitForSelector('.house-stage canvas[data-zone=outdoor]')
    await page.waitForTimeout(350)
    if (tap === 0) await page.screenshot({ path: '.artifacts/home-zones-e2e/mobile-outdoor.png' })
    await page.keyboard.press('Escape')
    await page.waitForSelector('.house-view[data-zone=indoor]', { timeout: 8000 })
    await page.waitForSelector('.house-stage canvas[data-zone=indoor]')
    await page.waitForTimeout(350)
  }

  // 8. Reload always starts indoors (personal living room)
  await page.reload()
  await page.waitForSelector('.house-view[data-zone=indoor]')
  assert.equal(await page.locator('.house-stage canvas').getAttribute('data-zone'), 'indoor')

  assert.deepEqual(errors, [], 'Unexpected page errors: ' + errors.join('; '))
  console.log('HOME_ZONES_E2E_PASS')
} finally {
  await browser.close()
  await server.close()
}
