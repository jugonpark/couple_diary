import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
process.env.DIARY_TEST = '1'
await mkdir('.artifacts/mobile', { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 4394, strictPort: true } })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const url = server.resolvedUrls.local[0]
  const a = await browser.newPage({ viewport: { width: 390, height: 844 } })
  const b = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  const post = async (data) => {
    const response = await a.request.post(url + 'api/pair', {
      data,
      headers: { Origin: new URL(url).origin },
    })
    if (!response.ok()) throw Error(await response.text())
    return response.json()
  }
  const { token } = await post({ action: 'create', role: 0 })
  const { invite } = await post({ action: 'sync', token })
  const other = await post({ action: 'join', code: invite })
  for (const [page, key] of [
    [a, token],
    [b, other.token],
  ]) {
    await page.addInitScript((t) => localStorage.setItem('our-trip-pair', t), key)
    await page.goto(url)
  }
  await a.waitForSelector('.explorer-key [data-online=true]')
  const answerDay = (await post({ action: 'sync', token })).daily.today.day
  for (const id of [token, other.token])
    await post({ action: 'answerDay', token: id, answerDay, answer: '겨울 바다에 가고 싶어' })
  await a.waitForSelector('.couple-key .bond-meter [fill=currentColor]')
  await b.locator('.desk-chat').click()
  await b.locator('#home-chat input').fill('먼저 도착했어')
  await b.locator('#home-chat form button').click()
  await a.waitForSelector('.couple-key .chat-unread')
  await a.screenshot({ path: '.artifacts/mobile/heart-unread.png' })
  await b.close()
  await a.waitForSelector('.explorer-key [aria-label="짝꿍 · 오프라인"]')
  await a.locator('.couple-key').click()
  await a.getByRole('log').getByText('먼저 도착했어').waitFor()
  await a.waitForTimeout(500)
  await a.screenshot({ path: '.artifacts/mobile/chat-offline.png' })
  console.log('PASS desktop chat, shared answer heart, incoming notification, online to offline')
} finally {
  await browser.close()
  await server.close()
}
