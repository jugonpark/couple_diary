import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
process.env.DIARY_TEST = '1'
await mkdir('.artifacts', { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 4327, strictPort: true } })
const browser = await chromium.launch({
  channel: 'chrome',
  args: [
    '--enable-unsafe-swiftshader',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
  ],
})
const click = async (p, name) => {
  const more = p.locator('[data-shelf=closed] .shelf-toggle')
  if (/잠자기|TV 보기|비 구경|자율 생활/.test(name) && await more.isVisible()) await more.click()
  await p.getByRole('dialog').getByRole('button', { name, exact: true }).click()
}
const shot = (p, name) => p.screenshot({ path: '.artifacts/yard-' + name + '.png' })
const errors = []
async function open(width, height) {
  const p = await browser.newPage({ viewport: { width, height } })
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(14000)
  await p.goto(server.resolvedUrls.local[0])
  const startBtn = p.getByRole('button', { name: /내 집으로 시작|시작하기/ })
  if (await startBtn.isVisible({ timeout: 2500 }).catch(() => false)) {
    const input = p.locator('input[type="text"], input:not([type])').first()
    if (await input.isVisible().catch(() => false)) await input.fill('모카')
    await startBtn.click()
  }
  await p.waitForSelector('.house-tabs [data-motion]')
  await p.waitForTimeout(1100)
  return p
}
try {
  const p = await open(1360, 850)
  const tabs = p.locator('.house-tabs button')
  await tabs.last().click()
  await click(p, '소파에 앉기')
  await p.waitForSelector('.house-tabs button:last-child[data-motion=sit]')
  await p.waitForSelector('.house-tabs button:last-child[data-frame$="raccoon-sofa.png"]')
  await p.waitForTimeout(700)
  await shot(p, 'sofa')
  const seated = Number(await tabs.last().getAttribute('data-art-height'))
  assert.ok(seated > 1.25 && seated <= 1.4)
  const seat = await tabs.last().getAttribute('data-location')
  await tabs.first().click()
  await click(p, '소파에 앉기')
  await p.waitForSelector('.house-tabs button:first-child[data-frame$="bear-sofa.png"]')
  await p.waitForTimeout(750)
  await shot(p, 'sofa-pair')
  assert.equal(await tabs.last().getAttribute('data-location'), seat)
  assert.equal(Number(await tabs.first().getAttribute('data-art-height')), seated)
  const [left, right] = await tabs.evaluateAll((nodes) =>
    nodes.map((n) => n.dataset.location.split(',').map(Number)),
  )
  assert.equal(left[1], right[1])
  assert.ok(right[0] - left[0] > 0.94 && right[0] - left[0] < 1.15)
  await tabs.last().click()
  await click(p, 'TV 보기')
  await p.waitForTimeout(500)
  assert.match(await tabs.last().getAttribute('data-frame'), /raccoon-sofa\.png$/)
  assert.match(await tabs.first().getAttribute('data-frame'), /bear-sofa\.png$/)
  await click(p, '잠자기')
  await p.waitForSelector('.house-tabs button:last-child[data-motion=sleep]')
  await p.waitForTimeout(700)
  await shot(p, 'bed')
  assert.ok(Number(await tabs.last().getAttribute('data-art-height')) > 0.8)
  const pillow = await tabs.last().getAttribute('data-location')
  await tabs.first().click()
  await click(p, '잠자기')
  await p.waitForFunction(
    () =>
      document.querySelectorAll('.house-tabs [data-motion=sleep][data-frame$="bedtime.png"]').length === 2,
  )
  await p.waitForTimeout(700)
  await shot(p, 'bed-pair')
  assert.equal(await tabs.last().getAttribute('data-location'), pillow)
  const [a, b] = await tabs.evaluateAll((nodes) =>
    nodes.map((n) => n.dataset.location.split(',').map(Number)),
  )
  assert.equal(a[1], b[1])
  assert.ok(Math.abs(b[0] - a[0] - 1.25) < 0.02)
  await p.setViewportSize({ width: 390, height: 844 })
  await p.waitForTimeout(500)
  await shot(p, 'bed-mobile')
  await p.setViewportSize({ width: 1360, height: 850 })
  await tabs.last().click()
  await click(p, '마당으로')
  await p.waitForSelector('.house-view[data-zone=outdoor]')
  await p.waitForSelector('.house-tabs button:last-child[data-location="0.50,5.25"]')
  await p.waitForTimeout(850)
  await shot(p, 'walk')
  await click(p, '꽃길')
  await p.getByRole('button', { name: '정원으로', exact: true }).waitFor()
  await p.waitForTimeout(740)
  await shot(p, 'arch')
  await click(p, '소풍 언덕')
  await p.locator('.yard-panel').getByText('일기 쓰기').waitFor()
  await p.waitForTimeout(750)
  await shot(p, 'picnic')
  assert.match(await tabs.last().getAttribute('data-frame'), /raccoon-sit\.webp$/)
  assert.equal(await tabs.last().getAttribute('data-motion'), 'sit')
  await p.setViewportSize({ width: 390, height: 844 })
  if (!(await p.getByRole('button', { name: '선착장', exact: true }).isVisible().catch(() => false))) {
    await p.getByRole('button', { name: '마당 꾸미기', exact: true }).click()
    await p.getByRole('button', { name: '산책길 · 정원 · 선착장', exact: true }).click()
  }
  await click(p, '선착장')
  await p.locator('.yard-panel').getByText('여행지 고르기').waitFor()
  await p.waitForTimeout(750)
  await shot(p, 'pier')
  await p.setViewportSize({ width: 1360, height: 850 })
  await click(p, '여행지 고르기')
  await p.locator('.life-map').waitFor()
  await click(p, '외출')
  await click(p, '집 안으로')
  await p.waitForSelector('.house-view[data-zone=indoor]')
  await p.waitForSelector('.house-tabs button:last-child[data-location="0.50,2.95"]', { timeout: 30000 })
  await p.waitForTimeout(800)
  await shot(p, 'return')
  assert.deepEqual(errors, [])
  console.log('raccoon sit, sleep, exit, arch, picnic, pier, travel map and return passed')
} finally {
  await browser.close()
  await server.close()
}
