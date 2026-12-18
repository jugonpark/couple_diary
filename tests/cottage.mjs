import { preview } from 'vite'
import { chromium } from 'playwright-core'
import { strict as assert } from 'node:assert'
import { mkdir } from 'node:fs/promises'
process.env.DIARY_TEST = '1'
const server = await preview({ preview: { port: 4379, host: '127.0.0.1', strictPort: true } })
const url = server.resolvedUrls.local[0]
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
const folder = '.artifacts/cottage/'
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
  await snap('day')
  await p.getByRole('button', { name: '집 꾸미기' }).click()
  await p.getByRole('button', { name: '내 집 공개하기' }).click()
  await p.getByText('공개 배치 업데이트').waitFor()
  await p.getByRole('button', { name: '접기', exact: true }).click()
  let night = new Date().setHours(22, 0, 0, 0)
  // Pick a routine slot in which the recipient is awake.
  while ((Math.floor(night / 21000) + 1) % 3 !== 2) night += 21000
  await p.clock.setFixedTime(night)
  await p.reload()
  await ready()
  await snap('night')
  await request(a, 'space', { space: { kind: 'mail', text: '보고 싶어', gift: 1 } })
  const bubble = p.locator('.happy-line')
  await bubble.filter({ hasText: '별빛 쿠키' }).waitFor()
  await p.waitForTimeout(550)
  await snap('letter')
  const received = await request(partner, 'sync')
  assert.equal(received.spaces.arrivals.find((n) => n.kind === 'mail').seen, 0)
  await p.reload()
  await ready()
  assert.equal(await bubble.count(), 0)
  await request(a, 'sendParcel', {
    item: 'beret',
    wrap: { paper: 'sky', ribbon: 'honey', letter: '잘 어울릴 거야' },
  })
  await bubble.filter({ hasText: '선물' }).waitFor()
  await p.waitForTimeout(550)
  await snap('gift')
  const parcel = (await request(partner, 'sync')).parcels[0]
  assert.equal(parcel.opened, null)
  assert.equal(parcel.letter, '')
  assert.deepEqual(errors, [])
  console.log('PASS daylight, night, unread mail, reload, unopened parcel')
} finally {
  await b.close()
  await server.close()
}
