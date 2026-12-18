import { preview } from 'vite'
import { chromium } from 'playwright-core'
import { strict as assert } from 'node:assert'
import { mkdir } from 'node:fs/promises'
process.env.DIARY_TEST = '1'
const server = await preview({ preview: { port: 4382, host: '127.0.0.1', strictPort: true } })
const url = server.resolvedUrls.local[0]
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
const folder = '.artifacts/exhibit/'
await mkdir(folder, { recursive: true })
try {
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
  p.setDefaultTimeout(15000)
  const errors = []
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.log(e.message)
  })
  const snap = (name) => p.screenshot({ path: folder + name + '.png' })
  const request = async (token, action, extra = {}) => {
    const res = await p.request.post(url + 'api/pair', {
      headers: { origin: url.slice(0, -1) },
      data: { token, action, ...extra },
    })
    const data = await res.json()
    if (!res.ok()) throw Error(data.error)
    return data
  }
  const a = (await request(null, 'create', { role: 0 })).token
  const wallet = { inventory: 0, outfits: [0, 0], owned: false, wearing: [false, false], earned: 80 }
  const code = (await request(a, 'sync', { wallet })).invite
  const partner = (await request(null, 'join', { code })).token
  await request(partner, 'sync', { wallet: { ...wallet, earned: 0 } })
  await p.addInitScript((token) => localStorage.setItem('our-trip-pair', token), partner)
  await p.clock.setFixedTime(new Date().setHours(12, 0, 0, 0))
  await p.goto(url)
  const ready = async () => {
    await p.waitForSelector('.house-tabs button[data-art-height]', { state: 'attached' })
    await p.waitForTimeout(1400)
  }
  await ready()

  const tap = async (name) => p.getByRole('button', { name, exact: true }).click()
  const image = await p.locator('.house-stage canvas').evaluate((canvas) => {
    const tiny = document.createElement('canvas')
    tiny.width = 360
    tiny.height = 240
    const ctx = tiny.getContext('2d')
    ctx.fillStyle = '#9cd9ef'
    ctx.fillRect(0, 0, 360, 240)
    ctx.drawImage(canvas, 0, canvas.height * 0.32, canvas.width, canvas.height * 0.31, 0, 0, 360, 240)
    return tiny.toDataURL('image/webp', 0.88)
  })
  const entry = { day: '2026.03.14', time: '', text: '우리 집에서 함께', kind: '사진', image }
  await request(a, 'write', { entry })
  await request(a, 'souvenirPick', { spotId: 'beach', pick: 'sea-glass' })
  await request(partner, 'souvenirPick', { spotId: 'beach', pick: 'mini-lighthouse' })
  const shared = async () => {
    await tap('집 꾸미기')
    await tap('둘만의 집으로')
    await p.locator('.space-name').filter({ hasText: '둘만의 집' }).waitFor()
  }
  await shared()
  await tap('집 꾸미기')
  await tap('사진 액자 · 기념품 선반')
  await p.locator('.exhibit-album button').first().click()
  await p.waitForSelector('canvas[data-frame0=ready]')
  await p.waitForTimeout(450)
  await snap('frames')
  await tap('기념품 선반')
  await tap('선반 1번')
  await p.locator('.exhibit-list button').first().click()
  await p.locator('.exhibit-list button').filter({ hasText: '1번' }).waitFor()
  await snap('shelf')
  await tap('접기')
  const state = await request(a, 'sync')
  assert.equal(state.house.display.shelf[0], 'bottle')
  assert.equal(state.house.display.frames[0], state.entries.find((e) => e.kind === '사진').id)
  await p.reload()
  await ready()
  await shared()
  await p.waitForSelector('canvas[data-frame0=ready]')
  await p.waitForTimeout(1000)
  await snap('living')
  await p.locator('.happy-line').filter({ hasText: '3월 14일' }).waitFor({ timeout: 75000 })
  await snap('recall')
  const bounds = await p.locator('.happy-line').boundingBox()
  assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= 390)
  await request(a, 'house', {
    houseChange: {
      type: 'display',
      section: 'frames',
      slot: 0,
      item: null,
      revision: state.house.display.revision,
    },
  })
  await p.waitForSelector('canvas[data-frame0=ready]', { state: 'detached' })
  await p.reload()
  await ready()
  await shared()
  await p.locator('.happy-line').filter({ hasText: '바다유리 등대병' }).waitFor({ timeout: 75000 })
  await snap('story-shelf')
  assert.deepEqual(errors, [])
  console.log('PASS shared photo, shelf, partner sync, reload, autonomous memory')
} catch (e) {
  await snap('failed')
  throw e
} finally {
  await b.close()
  await server.close()
}
