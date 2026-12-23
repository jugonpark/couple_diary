import { chromium } from 'playwright-core'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { mkdtemp, mkdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { betaKey, invites } from './betaFixtures.mjs'
import { newHome } from '../src/home/home.ts'
import { initial } from '../src/game.ts'
import { defaultProfiles } from '../src/pair.ts'
import { hybrids } from '../src/garden/flowerCatalog.ts'

const root = await mkdtemp(join(tmpdir(), 'progress-synthetic-'))
const origin = 'http://127.0.0.1:4397'
const name = 'mockprogress'
const env = {
  ...process.env,
  HOST: '127.0.0.1',
  PORT: '4397',
  DATA_DIR: root,
  PUBLIC_ORIGIN: '',
  DIARY_BETA_INVITES: invites(name),
}
delete env.DIARY_PG_CONFIG
delete env.DIARY_LOCAL_TLS_DIR
let browser, app
async function start() {
  app = spawn(process.execPath, ['server/start.ts'], {
    env,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  await Promise.race([
    once(app.stdout, 'data'),
    once(app, 'exit').then(() => {
      throw Error('start failed')
    }),
  ])
}
async function stop() {
  if (app && app.exitCode === null && !app.signalCode) {
    const exit = once(app, 'exit')
    app.kill()
    await exit
  }
}
const errors = []
const click = (p, name) => p.getByRole('button', { name, exact: true }).click()
try {
  await start()
  await mkdir('.artifacts', { recursive: true })
  browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
  async function open(width, action, seed) {
    const p = await browser.newPage({ viewport: { width, height: 844 } })
    p.setDefaultTimeout(16000)
    p.on('pageerror', (e) => errors.push(e.message))
    const result = await p.request.post(origin + '/api/account', {
      headers: { origin },
      data: { action, name, password: 'mock-progress-2026!', betaKey: betaKey(name) },
    })
    assert.equal(result.status(), 200)
    const { user } = await result.json()

    const prefix = 'user:' + user.id + ':'
    if (seed)
      await p.addInitScript(
        ({ prefix, seed }) => {
          for (const [key, value] of Object.entries(seed))
            if (!localStorage.getItem(prefix + key)) localStorage.setItem(prefix + key, JSON.stringify(value))
        },
        { prefix, seed },
      )
    await p.goto(origin + '/#travel')
    if (width < 800) {
      await click(p, '전체 메뉴')
      await click(p, '커플 공간')
    } else {
      await p.getByRole('button', { name: /^(내 )?다이어리$/ }).click()
      await click(p, '둘이 쓰기')
    }
    const panel = p.locator('.personal-backup').filter({ hasText: '내 캐릭터 · 성장 관리' })
    await panel.waitFor()
    if (!(await panel.evaluate((el) => el.open))) await panel.locator('summary').click()
    const wait = (text) => panel.getByRole('status').filter({ hasText: text }).waitFor()
    const local = (key) => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), prefix + key)
    const read = async () =>
      (
        await p.request.post(origin + '/api/space', {
          headers: { origin },
          data: { action: 'readProgress', userId: user.id },
        })
      ).json()
    const shot = async (label) => {
      await panel.scrollIntoViewIfNeeded()
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      await p.screenshot({ path: '.artifacts/progress-' + label + '.png' })
    }
    return { p, panel, local, read, wait, shot, user }
  }
  const cast = defaultProfiles('cat', 'rabbit')
  cast[0].nickname = '구름'
  const game = {
    ...initial(Date.now()),
    stars: 135,
    friends: { '0-cat': { total: 9, day: '2026.01.01', done: ['pet'] } },
  }
  const house = { ...newHome(), theme: 'mint', marks: { '0-3': 1 }, rare: { '0-legend': 1 } }
  const life = { unlocked: [hybrids[0].id], museum: { seen: [1, 0, 0, 0, 0, 0], display: [0] } }
  const seed = {
    'our-trip-v1': game,
    'our-trip-cast-v1': cast,
    'our-trip-notes': {
      house,
      life,
      entries: [{ kind: '일기', day: '2020.01.01', text: '가상 기록', id: 'test1', author: 0, time: '' }],
    },
  }
  const a = await open(390, 'register', seed)
  await a.wait('계정에 저장했어요')
  const { value } = await a.read()
  assert.equal(value.xp, 135)
  assert(value.points['0-cat'] >= 1)
  assert.deepEqual(value.cast, cast)
  assert(!JSON.stringify(value).includes('가상 기록'))
  assert.equal((await a.local('our-trip-notes')).house.theme, 'mint')
  await a.shot('390')
  await a.p.close()
  await stop()
  await start()
  const b = await open(1366, 'login')
  await b.wait('계정에 저장했어요')
  const restored = await b.local('our-trip-v1')
  assert.equal(restored.travelXp, 135)
  assert.equal(restored.stars, 0)
  assert.deepEqual(restored.friends, game.friends)
  assert.deepEqual(restored.growthPoints, value.points)
  assert.deepEqual(await b.local('our-trip-cast-v1'), cast)
  const notes = await b.local('our-trip-notes')
  assert.deepEqual(notes.house.marks, house.marks)
  assert.deepEqual(notes.house.rare, house.rare)
  assert.deepEqual(notes.life.unlocked, life.unlocked)
  assert.deepEqual(notes.life.museum.seen, life.museum.seen)
  assert.deepEqual(notes.life.museum.display, [])
  assert.deepEqual(notes.entries, [])
  await b.shot('desktop')
  let writes = 0
  await b.p.route('**/api/space', (route) => {
    const action = route.request().postDataJSON().action
    if (action === 'saveProgress') writes++
    return action === 'readProgress' ? route.abort() : route.continue()
  })
  await click(b.p, '진행도 다시 확인')
  await b.wait('맞추지 못했어요')
  assert.equal(writes, 0)
  assert.deepEqual(await b.local('our-trip-cast-v1'), cast)
  await b.p.unroute('**/api/space')
  await click(b.p, '진행도 다시 확인')
  await b.wait('계정에 저장했어요')
  const c = await open(390, 'login', {
    'our-trip-cast-v1': ['bear', 'rabbit'],
    'our-trip-v1': { ...game, stars: 150 },
  })
  await c.wait('서로 다른')
  assert.deepEqual(await c.local('our-trip-cast-v1'), ['bear', 'rabbit'])
  assert.deepEqual((await b.read()).value.cast, cast)
  assert.equal((await b.read()).value.xp, 150)
  await c.shot('conflict')
  await c.panel.getByRole('button', { name: /기기 캐릭터 사용/ }).click()
  await c.wait('계정에 저장했어요')
  await click(b.p, '진행도 다시 확인')
  await b.p.waitForFunction(() =>
    Object.keys(localStorage).some(
      (k) => k.endsWith(':our-trip-cast-v1') && JSON.parse(localStorage[k])[0].species === 'bear',
    ),
  )
  assert.equal((await b.local('our-trip-v1')).travelXp, 150)
  const userId = b.user.id
  const profile = { ...cast[0], nickname: '이전구름' }
  const create = await b.p.request.post(origin + '/api/pair', {
    headers: { origin },
    data: { action: 'create', role: 1, userId, room: null, profile },
  })
  assert.equal(create.status(), 200)
  const { room } = await create.json()
  const leave = await b.p.request.post(origin + '/api/account', {
    headers: { origin },
    data: { action: 'leave', room, userId, name, password: 'mock-progress-2026!' },
  })
  assert.equal(leave.status(), 200)
  await b.p.close()
  await c.p.close()
  const d = await open(390, 'login')
  await d.wait('계정에 저장했어요')
  assert.deepEqual((await d.read()).lastCharacter, { role: 1, profile })
  assert.equal((await d.local('our-trip-v1')).travelXp, 150)
  assert.equal((await d.local('our-trip-cast-v1'))[1].species, 'rabbit')
  d.p.once('dialog', (dialog) => dialog.accept())
  await d.panel.getByRole('button', { name: /이전 내 캐릭터 사용/ }).click()
  await d.p.waitForFunction(() =>
    Object.keys(localStorage).some(
      (k) => k.endsWith(':our-trip-cast-v1') && JSON.parse(localStorage[k])[1].nickname === '이전구름',
    ),
  )
  assert.deepEqual((await d.read()).value.cast[1], profile)
  await d.shot('after-leave')
  assert.deepEqual(errors, [])
  console.log('personal XP, growth, cast, collections, restart, new device and conflict passed')
} finally {
  await browser?.close()
  await stop()
  await rm(root, { recursive: true, force: true })
}
