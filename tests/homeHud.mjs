import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { mkdir } from 'node:fs/promises'
import { preview } from 'vite'
process.env.DIARY_TEST = '1'
const server = process.env.HUD_URL
  ? null
  : await preview({ preview: { host: '127.0.0.1', port: 4329, strictPort: true } })
await mkdir('.artifacts', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await browser.newPage()
  p.setDefaultTimeout(6000)
  await p.goto(process.env.HUD_URL || server.resolvedUrls.local[0])
  await p.waitForSelector('.house-tabs [data-motion]', { timeout: 20000 })
  const click = (name) => p.getByRole('button', { name, exact: true }).click()
  for (const [width, height] of [
    [390, 844],
    [1440, 900],
    [1280, 720],
    [320, 640],
    [844, 390],
    [2560, 1080],
  ]) {
    await p.setViewportSize({ width, height })
    const snap = async (name) => {
      await p.waitForTimeout(350)
      await p.screenshot({ path: '.artifacts/hud-' + width + name + '.png' })
      const blocked = await p.locator('dialog[open] button:visible').evaluateAll((ns) =>
        ns
          .filter((n) => {
            const r = n.getBoundingClientRect()
            return !n.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
          })
          .map((n) => n.innerText || n.ariaLabel),
      )
      assert.deepEqual(blocked, [], width + ' ' + name + ' blocked ' + blocked.join(','))
    }
    await snap('home')
    if(width<=760){
      await click('집 꾸미기')
      await click('캐릭터 · 요리 · 생활 동작')
      await snap('tools')
      await click('더보기')
      await snap('more')
      await click('잠자기')
      await click('생활 접기')
      await click('집 앞으로 외출')
      await snap('yard')
      await click('내 집으로')
      continue
    }
    assert.equal(await p.locator('[data-shelf] button:visible').count(), 5)
    await click('더보기')
    await snap('more')
    await p.keyboard.press('Escape')
    await click('메뉴 숨기기')
    assert.equal(await p.locator('dialog[open] button:visible').count(), 1)
    await click('메뉴 보이기')
    await click('더보기')
    await click('잠자기')
    await p.waitForSelector('[data-shelf=closed]')
  }
} finally {
  await browser.close()
  await server?.close()
}
