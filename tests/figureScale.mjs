import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
process.env.DIARY_TEST = '1'
await mkdir('.artifacts', { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 4310, strictPort: true } })
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } })
  const click = (name) => p.getByRole('button', { name, exact: true }).click()
  await p.goto(server.resolvedUrls.local[0] + '?tools#travel')
  await p.waitForSelector('[data-renderer=paper]')
  await click('여행 안내')
  await click('낮')
  await click('닫기')
  await p.keyboard.press('1')
  await p.waitForTimeout(500)
  const sample = async (key) => {
    const sizes = await p
      .locator('.characters button')
      .evaluateAll((items) => items.map((item) => item.getBoundingClientRect().height))
    console.log(key, sizes)
    await p.screenshot({
      path: '.artifacts/' + (process.env.BASELINE ? 'before' : 'after') + '-' + key + '.png',
    })
    return sizes
  }
  const idle = await sample('idle')
  await click('교감하기')
  await click('포옹하기')
  await p.waitForSelector('[data-frame$="hug2.webp"]')
  await p.waitForTimeout(480)
  const hug = await sample('hug')
  if (!process.env.BASELINE) for (const i of [0, 1]) assert.ok(Math.abs(idle[i] / hug[i] - 1) < 0.04)
  for (const stage of [0, 1, 2]) {
    await p.reload()
    await p.waitForSelector('[data-renderer=paper]')
    if (stage) {
      await p.locator('.more-key').click()
      await p.locator('.tests-toggle').click()
      await p.locator('.tests-stages button').nth(stage).click()
      await p.keyboard.press('Escape')
      await p.waitForSelector('main.stage' + stage)
      await p.waitForTimeout(1300)
    }
    await p.keyboard.press('2')
    const right = p.locator('.characters button').nth(1)
    const start = await right.boundingBox()
    await p.keyboard.down('Shift')
    await p.keyboard.down('ArrowRight')
    await p.waitForTimeout(2100)
    await p.keyboard.up('ArrowRight')
    await p.keyboard.up('Shift')
    await sample('edge-' + stage)
    assert.ok((await right.boundingBox()).x > start.x + 30)
  }
} finally {
  await b.close()
  await server.close()
}
