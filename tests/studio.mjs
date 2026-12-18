import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
process.env.DIARY_TEST = '1'
await mkdir('.artifacts', { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 4306, strictPort: true } })
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: [
    '--enable-unsafe-swiftshader',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
  ],
})
const errors = []
const open = async (width, height) => {
  const p = await browser.newPage({ viewport: { width, height }, hasTouch: true })
  p.setDefaultTimeout(27000)
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(server.resolvedUrls.local[0] + '#travel')
  await p.waitForSelector('[data-renderer=paper]')
  return p
}
const click = async (p, name) => {
  const more = p.locator('[data-shelf=closed] .shelf-toggle')
  if (/잠자기|TV 보기|비 구경|자율 생활/.test(name) && await more.isVisible()) await more.click()
  await p.getByRole('button', { name, exact: true }).click()
}

const enter = async (p) => {
  await click(p, '교감하기')
  await click(p, '둘만의 집')
  await p.waitForSelector('.house-tabs button[data-motion]')
}
const snap = async (p, name) => {
  await p.waitForTimeout(1250)
  await p.screenshot({ path: '.artifacts/studio-' + name + '.png' })
}
try {
  const p = await open(1280, 830)
  await p.evaluate(() => {
    const k = 'our-trip-v1'
    const g = JSON.parse(localStorage.getItem(k))
    localStorage.setItem(k, JSON.stringify({ ...g, stars: 180 }))
  })
  await p.reload()
  await enter(p)
  await p.locator('.house-nav button').first().click()
  await click(p, '거실')
  await click(p, 'TV 보기')
  await snap(p, 'tv')
  await p.locator('.store-link').click()
  await snap(p, 'shop')
  await p.locator('.furniture-grid button').first().click()
  await p.locator('.furn-primary').click()
  await click(p, '90° 회전')
  const area = await p.locator('.house-stage canvas').boundingBox()
  await p.mouse.move(area.x + area.width * 0.5, area.y + area.height * 0.7)
  await p.mouse.down()
  // Centre the pick on the room viewport, excluding the open furniture drawer.
  const roomWidth = area.width - (await p.locator('.house-panel').boundingBox()).width - 24
  const dragX = area.x + roomWidth * 0.74
  await p.mouse.move(dragX, area.y + area.height * 0.27, { steps: 4 })
  await p.waitForSelector('.place-controls .furn-primary:disabled')
  await p.mouse.move(dragX, area.y + area.height * 0.61, { steps: 8 })
  await p.mouse.up()
  await p.waitForSelector('.place-controls .furn-primary:enabled')
  await click(p, '→ 미세 이동')
  await click(p, '배치 저장')
  await p.waitForSelector('.furniture-grid')
  assert.match(await p.locator('.store-link').innerText(), /170/)
  await click(p, '생활로')
  await click(p, '비 구경')
  await snap(p, 'rain')
  await p.setViewportSize({ width: 390, height: 844 })
  await click(p, '침실')
  await p.locator('.store-link').click()
  await snap(p, 'small')
  assert.ok(await p.locator('dialog').evaluate((d) => d.scrollWidth <= d.clientWidth))
  await p.reload()
  await enter(p)
  await click(p, '주방')
  await snap(p, 'kitchen')
  const diary = await p.evaluate(() => JSON.parse(localStorage.getItem('our-trip-notes')))
  assert.equal(diary.house.places.find((s) => s.item === 'lamp').turn, 1)
  assert.ok(diary.house.places.find((s) => s.item === 'lamp').x > 2)
  assert.equal(diary.entries.filter((e) => /TV|빗소리/.test(e.text)).length, 2)
  await p.setViewportSize({ width: 1280, height: 830 })
  for (const name of ['달빛 전신거울', '작은 수족관', '빈티지 라디오']) {
    await p.locator('.store-link').click()
    await p.locator('.furniture-grid button').filter({ hasText: name }).click()
    await p.locator('.furn-primary').click()
    await click(p, '배치 저장')
    await p.waitForSelector('.furniture-grid')
  }
  await click(p, '생활로')
  await p.locator('.activity-tabs button').last().click()
  await click(p, '음악 듣기')
  await click(p, '듣기')
  await click(p, '끄기')
  await click(p, '물고기 키우기')
  await click(p, '먹이 주기')
  await p.getByText('오늘 완료').waitFor()
  await snap(p, 'fish')
  await click(p, '거울 사진')
  await click(p, '사진 찍기')
  await p.getByText(/다이어리에 둘의 사진/).waitFor()
  await snap(p, 'mirror')
  await p.reload()
  await click(p, '메뉴')
  await p.locator('.house-launch').click()
  await p.waitForSelector('.house-stage')
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('our-trip-notes')))
  assert.equal(saved.house.fish.meals, 1)
  assert.ok(saved.entries.some((e) => e.kind === '사진' && e.image?.length > 4000))
  assert.deepEqual(errors, [])
  console.log('expansion, TV, rain, purchase, free placement, rotation, mobile and reload passed')
} finally {
  await browser.close()
  await server.close()
}
