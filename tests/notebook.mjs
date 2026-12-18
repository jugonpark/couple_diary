import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
process.env.DIARY_TEST = '1'
await mkdir('.artifacts', { recursive: true })
const server = await preview({ configLoader: 'runner', build: { outDir: process.env.DIARY_PREVIEW_OUT || 'dist' }, preview: { host: '127.0.0.1', port: 4326, strictPort: true } })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await browser.newPage({ viewport: { width: 1360, height: 860 } })
  const click = (name) => p.getByRole('button', { name, exact: true }).click()
  const openDiary = () => p.getByRole('button', { name: /^(내 )?다이어리$/ }).click()
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(server.resolvedUrls.local[0] + '#travel')
  await openDiary()
  const scope = p.getByText('나만 볼 수 있어요', { exact: true })
  await scope.waitFor()
  assert.equal(await p.getByLabel('기록 내용').getAttribute('aria-describedby'), await scope.getAttribute('id'))
  await click('설렘')
  const body = p.getByLabel('기록 내용')
  const note = '오늘은 둘이 걷다가 작은 꽃집에 들렀다.\n네가 골라 준 분홍 장미를 책상에 꽂아 두었다.'
  await body.fill(note)
  await click('다음 날')
  await p.getByText('이 탭에 임시 저장됨').waitFor({ state: 'hidden' })
  assert.equal(await body.inputValue(), '')
  await click('이전 날')
  await p.getByText('이 탭에 임시 저장됨').waitFor()
  assert.equal(await body.inputValue(), note)
  await click('닫기')
  await openDiary()
  await p.getByText('이 탭에 임시 저장됨').waitFor()
  assert.equal(await body.inputValue(), note)
  for (const [width, height] of [
    [1360, 860],
    [820, 740],
    [320, 640],
    [390, 844],
  ]) {
    await p.setViewportSize({ width, height })
    await p.waitForTimeout(340)
    await p.locator('dialog').evaluate((d) => (d.scrollTop = 0))
    await p.screenshot({ path: '.artifacts/notebook-' + width + '.png' })
    const dims = await p.locator('dialog').evaluate((d) => [d.scrollWidth, d.clientWidth])
    assert.ok(dims[0] <= dims[1] + 1, JSON.stringify({ width, dims }))
  }
  await click('달력으로 이동')
  await click('오늘')
  await body.focus()
  await p.setViewportSize({ width: 390, height: 380 })
  await p.waitForTimeout(300)
  await p.screenshot({ path: '.artifacts/notebook-short.png' })
  await body.press('Control+Enter')
  await p.locator('.entries article').first().waitFor()
  await p.setViewportSize({ width: 390, height: 844 })
  await click('기록 수정')
  assert.equal(await body.inputValue(), note)
  await click('취소')
  await click('다음 날')
  await click('이전 날')
  assert.equal(await body.inputValue(), '')
  assert.deepEqual(errors, [])
  console.log('draft restoration, date navigation, responsive layout, keyboard save and edit passed')
} finally {
  await browser.close()
  await server.close()
}
