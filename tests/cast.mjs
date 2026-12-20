import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
await mkdir('.artifacts', { recursive: true })
process.env.DIARY_TEST = '1'
const server = await preview({ preview: { host: '127.0.0.1', port: 4289, strictPort: true } })
const b = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: [
    '--enable-unsafe-swiftshader',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
  ],
})
try {
  const errors = []
  const fresh = async (width = 1280, height = 800) => {
    const p = await b.newPage({ viewport: { width, height } })
    p.setDefaultTimeout(20000)
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('response', async (r) => {
      if (r.url().endsWith('/api/pair') && r.request().postDataJSON()?.action === 'moment') {
        const response = await r.json()
        console.log(
          'shared scene',
          response.stage,
          response.moment,
          response.profiles.map((m) => m.species),
        )
      }
    })
    p.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
    })
    await p.goto(server.resolvedUrls.local[0] + '?tools#travel')
    await p.waitForSelector('[data-renderer=paper]')
    return p
  }
  const a = await fresh()
  const click = (name, p = a) => p.getByRole('button', { name, exact: true }).click()
  const shot = async (name, p = a) => {
    await p.screenshot({ path: '.artifacts/cast-' + name + '.png' })
    console.log(name)
  }
  const expectCast = async (p, first, second) => {
    await p.waitForFunction(
      ([x, y]) => {
        const buttons = [...document.querySelectorAll('.characters button[data-renderer=paper]')]
        return buttons.length === 2 && buttons[0].dataset.species === x && buttons[1].dataset.species === y
      },
      [first, second],
    )
  }
  const moment = async (name) => {
    await click('교감하기')
    await click(name)
  }
  const frame = (id, p = a) =>
    p.waitForFunction(
      (key) => document.querySelector('.characters button[data-frame$="' + key + '.webp"]'),
      id,
    )
  // Directional sheets identify the species and step in the frame fragment.
  const stride = (motion) => Promise.all(['rabbit', 'cat'].map(species =>
    a.waitForFunction(({ species, motion }) => {
      const actor = document.querySelector('.characters button[data-species="' + species + '"]')
      const frame = actor?.dataset.frame ?? ''
      return actor?.dataset.motion === motion && frame.includes(species + '-') &&
        (frame.includes(motion + '1') || (motion === 'walk' && /-diag-[du][lr]1$/.test(frame)))
    }, { species, motion })))
  const select = async (left, right) => {
    await moment('캐릭터 바꾸기')
    const groups = a.locator('.cast-picker fieldset')
    await groups.nth(0).getByRole('button', { name: left }).click()
    await groups.nth(1).getByRole('button', { name: right }).click()
    await shot('choose')
    await click('이 모습으로 여행하기')
  }
  for (const name of ['여행 안내', '낮', '닫기']) await click(name)
  await select('토끼', '고양이')
  await expectCast(a, 'rabbit', 'cat')
  await a.waitForTimeout(500)
  await shot('friends')
  await a.reload()
  await expectCast(a, 'rabbit', 'cat')
  for (const name of ['여행 안내', '낮', '닫기']) await click(name)
  await a.getByRole('button', { name: '토끼에게 말 걸기' }).click()
  await frame('rabbit-jump')
  await shot('hop')
  await click('오늘의 루틴')
  await click('시작')
  await Promise.all(['cat-read', 'rabbit-read'].map((k) => frame(k)))
  await a.waitForTimeout(500)
  await shot('read')
  await click('일시정지')
  await click('루틴 접기')
  await moment('산책하기')
  await stride('walk')
  await shot('walk')
  await moment('달리기')
  await stride('run')
  await shot('run')
  await moment('포옹하기')
  await a.waitForSelector('[data-frame$="embrace.png#rabbit-cat"]')
  await a.waitForTimeout(1000)
  await shot('hug')
  await moment('낮잠 자기')
  await frame('cat-sleep')
  await shot('sleep')
  await click('메뉴')
  await click('테스트 도구')
  for (let i = 0; i < 4; i++) await click('+25% 게이지 테스트')
  await a.waitForFunction(() => JSON.parse(localStorage.getItem('our-trip-v1')).photos.length === 1)
  await click('사진첩')
  await a.waitForSelector('.album-list img, dialog img')
  await shot('photo')
  await a.keyboard.press('Escape')
  await a.locator('dialog[open]').waitFor({ state: 'hidden' })
  await a.setViewportSize({ width: 360, height: 780 })
  const menu = a.locator('#trip-menu')
  if (!(await menu.isVisible())) await click('전체 메뉴')
  if (await menu.locator('.tests-panel').isVisible()) await click('테스트 도구')
  await menu.getByRole('button', { name: '캐릭터 바꾸기', exact: true }).click()
  await shot('mobile')
  await click('닫기')
  await a.setViewportSize({ width: 1280, height: 800 })
  for (const name of ['다이어리', '둘이 쓰기', '토끼', '둘만의 방 만들기']) await click(name)
  const code = await a.locator('.invite code').innerText()
  const p = await fresh(390, 844)
  for (const name of ['내 다이어리', '둘이 쓰기', '고양이']) await click(name, p)
  await p.getByLabel('초대 코드').fill(code)
  await click('참여', p)
  await expectCast(a, 'rabbit', 'cat')
  await expectCast(p, 'rabbit', 'cat')
  for (const page of [a, p]) await click('함께 산책하기', page)
  await moment('포옹하기')
  await click('수락하기', p)
  await Promise.all([a, p].map((page) => page.waitForSelector('[data-frame$="embrace.png#rabbit-cat"]')))
  await shot('shared', p)
  await click('둘이 한 컷')
  await a.getByText('우리 달력에 사진을 남겼어요!').waitFor()
  await click('산책 끝내기')
  await a.reload()
  await expectCast(a, 'rabbit', 'cat')
  await click('다이어리')
  await click('우리 달력')
  await a.waitForSelector('.entries img')
  await shot('journal')
  await click('커플 공간')
  await click('내 프로필 수정')
  await click('고양이')
  await click('프로필 저장')
  await expectCast(p, 'cat', 'cat')
  await p.keyboard.press('ArrowLeft')
  await p.waitForFunction(() => document.querySelector('.characters .mine[data-motion=walk]'))
  assert.deepEqual(errors, [])
  await a.route('**/characters/cat.png', (route) =>
    route.fulfill({ body: 'corrupt', contentType: 'image/png' }),
  )
  await a.reload()
  await a.waitForFunction(
    () => document.querySelectorAll('[data-renderer=canvas][data-species=cat]').length === 2,
  )
  // The hit area breathes with the cat, so click its live center like the main browser test.
  const cat = a.locator('.characters button').first()
  const box = await cat.boundingBox()
  assert.ok(box)
  await a.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await cat.locator('span:not(:empty)').waitFor({ state: 'visible' })
  await shot('fallback')
  assert.deepEqual(errors, [])
  console.log('Passed')
} finally {
  await b.close()
  server.httpServer.close()
}
