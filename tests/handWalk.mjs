import { chromium } from 'playwright-core'
import { preview } from 'vite'
import assert from 'node:assert/strict'
process.env.DIARY_TEST = '1'
const server = await preview({ preview: { port: 4345, host: '127.0.0.1', strictPort: true } })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  for (const ids of [
    ['raccoon', 'bear'],
    ['rabbit', 'cat'],
    ['cat', 'cat'],
  ]) {
    const mobile = ids[0] === 'cat'
    const p = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1200, height: 800 },
    })
    p.setDefaultTimeout(10000)
    await p.addInitScript((ids) => localStorage.setItem('our-trip-cast-v1', JSON.stringify(ids)), ids)
    await p.goto(server.resolvedUrls.local[0] + '#travel')
    await p.waitForSelector('[data-renderer=paper]')
    const click = (name) => p.getByRole('button', { name, exact: true }).click()
    await click('교감하기')
    await click('손잡기')
    await p.waitForFunction(() => document.querySelectorAll('[data-frame$="-stroll-side"]').length === 2)
    const positions = () =>
      p
        .locator('.characters button')
        .evaluateAll((ns) => ns.map((n) => n.dataset.position?.split(',').map(Number)))
    await p.waitForFunction(() => {
      const xs = Array.from(document.querySelectorAll('.characters button'), (n) =>
        Number(n.dataset.position?.split(',')[0]),
      )
      return xs.length === 2 && (xs[0] + xs[1]) / 2 < -0.65
    })
    await p.screenshot({ path: '.artifacts/stride-' + ids.join('-') + '.png' })
    await p.waitForTimeout(950)
    const start = await positions()
    for (const [key, view] of [
      ['ArrowDown', 'front'],
      ['ArrowUp', 'back'],
    ]) {
      await p.keyboard.down(key)
      await p.waitForFunction(
        (v) => document.querySelectorAll('[data-frame$="-stroll-' + v + '"]').length === 2,
        view,
      )
      await p.waitForTimeout(330)
      await p.keyboard.up(key)
      await p.waitForTimeout(180)
      await p.screenshot({
        path: '.artifacts/' + view + '-' + ids.join('-') + '.png',
        clip: mobile
          ? { x: 0, y: 230, width: 390, height: 350 }
          : { x: 200, y: 250, width: 550, height: 330 },
      })
    }
    await p.mouse.click(mobile ? 330 : 785, 440)
    await p.waitForTimeout(600)
    await p.screenshot({ path: '.artifacts/stride-back-' + ids.join('-') + '.png' })
    await p.waitForTimeout(1050)
    const right = await positions()
    await p.keyboard.down('ArrowLeft')
    await p.waitForTimeout(850)
    await p.keyboard.up('ArrowLeft')
    await p.waitForTimeout(1300)
    const end = await positions()
    console.log(ids, start, right, end)
    await p.screenshot({ path: '.artifacts/walking-' + ids.join('-') + '.png' })
    assert.ok(right[0][0] > start[0][0] + 0.1 && end[0][0] < right[0][0] - 0.1)
    for (const pos of [right, end])
      assert.ok(Math.abs(pos[1][0] - pos[0][0] - start[1][0] + start[0][0]) < 0.01)
    await p.locator('[data-near=release]').click()
    await p.waitForSelector('[data-near=release]', { state: 'detached' })
    await p.close()
  }
} finally {
  await browser.close()
  await server.close()
}
