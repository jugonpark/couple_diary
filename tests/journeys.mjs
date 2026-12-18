import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
process.env.DIARY_TEST = '1'
const server = await preview({ preview: { host: '127.0.0.1', port: 4396, strictPort: true } })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  await mkdir('.artifacts/mobile', { recursive: true })
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  p.setDefaultTimeout(20000)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  const click = (name) => p.getByRole('button', { name, exact: true }).click()
  const shot = async (name) => {
    await p.waitForTimeout(650)
    await p.screenshot({ path: '.artifacts/mobile/' + name + '.png' })
  }
  await p.clock.setFixedTime(new Date().setHours(13, 0, 0, 0))
  await p.goto(server.resolvedUrls.local[0])
  await p.locator('.life-bar .traveler-face').waitFor()
  await shot('desktop-home')
  await click('내 프로필과 여행 퀘스트')
  await p.locator('.passport').waitFor()
  await click('접기')
  await p.setViewportSize({ width: 390, height: 844 })
  await click('오늘')
  await shot('journeys')
  await p.locator('.journey-list button').last().click()
  await p.waitForSelector('main.stage2')
  await p.waitForTimeout(2000)
  await shot('surf')
  await click('여행 퀘스트')
  const first = p.locator('.trail-guide button[data-ready]').first()
  await first.click()
  await p.waitForSelector('.quest-key')
  await p.waitForTimeout(6000)
  await click('여행 퀘스트')
  await first.getByText('수집').waitFor()
  await first.click()
  await p.locator('.quest-story').filter({ hasText: '1/3' }).waitFor()
  await shot('first-find')
  await p.reload()
  await click('오늘')
  await p.locator('.journey-list button').filter({ hasText: /바닷가.*1\/3/ }).waitFor()
  await click('접기')
  await click('내 프로필과 상태')
  await p.locator('.passport progress[value="10"]').waitFor()
  assert.deepEqual(errors, [])
  console.log('PASS desktop profile, travel, shell collection, reload and level progress')
} finally {
  await browser.close()
  await server.close()
}
