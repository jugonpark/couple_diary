import { chromium } from 'playwright-core'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { betaKey, invites, image } from './betaFixtures.mjs'
import { newHome } from '../src/home/home.ts'
import { initial } from '../src/game.ts'
import { defaultProfiles } from '../src/pair.ts'
import { hybrids } from '../src/garden/flowerCatalog.ts'
import { withGuestPostgres } from './guestPostgres.mjs'

await withGuestPostgres(async ({ dir, file, client, restart }) => {
  const origin = 'http://127.0.0.1:4489'
  const name = 'guesttrial',
    password = 'guest-trial-2026!'
  const env = {
    ...process.env,
    HOST: '127.0.0.1',
    PORT: '4489',
    DATA_DIR: dir,
    PUBLIC_ORIGIN: '',
    DIARY_PG_CONFIG: file,
    DIARY_BETA_INVITES: invites(name, 'othertrial'),
  }
  delete env.DIARY_LOCAL_TLS_DIR
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
  let app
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
      const exited = once(app, 'exit')
      app.kill()
      await exited
    }
  }
  const errors = []
  const page = async (width = 390) => {
    const p = await browser.newPage({ viewport: { width, height: 844 } })
    p.setDefaultTimeout(16000)
    p.on('pageerror', (e) => errors.push(e.message))
    return p
  }
  const click = (p, name) => p.getByRole('button', { name, exact: true }).click()
  const post = async (p, endpoint, data) => {
    const res = await p.request.post(origin + '/api/' + endpoint, { headers: { origin }, data })
    assert.equal(res.status(), 200)
    return res.json()
  }
  const panel = async (p) => {
    const el = p.locator('.personal-backup').filter({ hasText: '내 캐릭터 · 성장 관리' })
    await el.waitFor()
    if (!(await el.evaluate((n) => n.open))) await el.locator('summary').click()
    await el.getByText('개인 진행도를 계정에 저장했어요.').waitFor()
    return el
  }
  try {
    await start()
    await mkdir('.artifacts', { recursive: true })
    const setup = await page()
    const { user } = await post(setup, 'account', {
      action: 'register',
      name,
      password,
      betaKey: betaKey(name),
    })
    const userId = user.id
    const account = {
      cast: defaultProfiles(),
      xp: 55,
      marks: { '0-3': 1 },
      rare: {},
      seen: [0, 0, 0, 0, 0, 0],
      unlocked: [],
      friends: {},
      points: {},
    }
    await post(setup, 'space', { userId, action: 'saveProgress', value: account })
    const read = async (p) => (await post(p, 'space', { action: 'readProgress', userId })).value
    const p = await page()
    const game = {
      ...initial(Date.now()),
      travelXp: 145,
      stars: 25,
      furniture: ['lamp'],
      friends: { '0-cat': { total: 7, day: '2026.01.01', done: ['pet'] } },
      growthPoints: { '0-cat': 12 },
    }
    game.photos = [
      {
        id: 1,
        stage: 1,
        day: '2020.01.01',
        reason: '여행지 도착',
        tasks: ['secret-synthetic'],
        sessions: 0,
        seconds: 0,
        image,
      },
    ]
    const cast = defaultProfiles('cat', 'rabbit')
    const seed = {
      'our-trip-v1': game,
      'our-trip-cast-v1': cast,
      'our-trip-notes': {
        entries: [
          { day: '2020.01.01', text: 'secret-synthetic', kind: '일기', author: 0, id: 'fake', time: '' },
        ],
        house: { ...newHome(), theme: 'mint', marks: { '0-3': 2 }, rare: { '0-legend': 1 } },
        life: { unlocked: [hybrids[0].id], museum: { seen: [1, 0, 0, 0, 0, 0] } },
      },
    }
    await p.addInitScript((seed) => {
      if (!localStorage.getItem('our-trip-v1'))
        for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, JSON.stringify(v))
    }, seed)
    await p.goto(origin + '/#travel')
    await click(p, '전체 메뉴')
    await click(p, '커플 공간')
    const original = () => p.evaluate((keys) => keys.map((k) => localStorage.getItem(k)), Object.keys(seed))
    const before = await original()
    const writes = []
    p.on('request', (request) => {
      if (request.url() === origin + '/api/space' && request.postDataJSON()?.action === 'saveProgress')
        writes.push(request.postDataJSON().value)
    })
    await click(p, '로그인')
    await p.getByLabel('아이디', { exact: true }).fill(name)
    await p.locator('input[type=password]').last().fill(password)
    await click(p, '로그인하고 이어가기')
    const box = await panel(p)
    assert.deepEqual(await read(p), account)
    assert.deepEqual(await original(), before)
    const stored = async () =>
      (await client.query('SELECT home_data FROM user_spaces WHERE owner_id=$1', [userId])).rows[0]
    assert.equal(JSON.parse((await stored()).home_data).__personalProgressV1.value.xp, 55)
    console.log('PG login: guest XP 145, account XP 55, no implicit import')
    const button = box.getByRole('button', { name: '이 기기 진행도 가져오기', exact: true })
    assert.equal(await button.count(), 1, 'missing guest import after login')
    await button.click()
    await click(box, '가져오기 취소')
    assert.equal(writes.length, 0)
    assert.deepEqual(await read(p), account)
    assert.deepEqual(await original(), before)
    await button.click()
    await box.scrollIntoViewIfNeeded()
    await p.screenshot({ path: '.artifacts/guest-390.png' })
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    let failed = false
    await p.route('**/api/space', async (route) => {
      if (route.request().postDataJSON().action !== 'saveProgress') return route.continue()
      failed = true
      await route.fetch()
      await route.abort()
    })
    await click(box, '계정 캐릭터 유지하고 가져오기')
    await box.getByText(/가져오지 못했어요/).waitFor()
    assert(failed)
    assert.deepEqual(await original(), before)
    await p.unroute('**/api/space')
    await click(box, '계정 캐릭터 유지하고 가져오기')
    await box.getByText(/진행도를 가져왔어요/).waitFor()
    // One journal point, one photo point and one favorite location, without the text or image.
    const expected = {
      ...account,
      xp: 145,
      marks: { '0-3': 3 },
      rare: { '0-legend': 1 },
      seen: [1, 0, 0, 0, 0, 0],
      unlocked: [hybrids[0].id],
      points: { ...game.growthPoints, '1-rabbit': 3 },
      friends: game.friends,
    }
    assert.deepEqual(await read(p), expected)
    await button.click()
    await click(box, '기기 캐릭터로 바꾸고 가져오기')
    await box.getByText(/진행도를 가져왔어요/).waitFor()
    expected.cast = cast
    assert.deepEqual(await read(p), expected)
    assert.deepEqual(await original(), before)
    const prefix = 'user:' + userId + ':'
    const local = (tab, key) => tab.evaluate((k) => JSON.parse(localStorage.getItem(k)), prefix + key)
    assert.equal((await local(p, 'our-trip-v1')).stars, 0)
    assert.deepEqual((await local(p, 'our-trip-v1')).furniture, [])
    assert.deepEqual((await local(p, 'our-trip-v1')).photos, [])
    for (const sent of writes) {
      assert.deepEqual(Object.keys(sent).sort(), Object.keys(account).sort())
      assert(!JSON.stringify(sent).includes('secret-synthetic'))
      assert(!JSON.stringify(sent).includes(image))
    }
    assert.deepEqual((await local(p, 'our-trip-notes')).entries, [])
    assert.notEqual((await local(p, 'our-trip-notes')).house.theme, 'mint')
    assert.equal((await client.query('select count(*) from entries')).rows[0].count, '0')
    assert.deepEqual(JSON.parse((await stored()).home_data).__personalProgressV1.value, expected)
    console.log('cancel, response loss, retry, repeated merge, two cast choices and guest bytes passed')
    const secondDevice = await page()
    await post(secondDevice, 'account', { action: 'login', name, password })
    await secondDevice.goto(origin + '/#travel')
    await click(secondDevice, '전체 메뉴')
    await click(secondDevice, '커플 공간')
    await panel(secondDevice)
    assert.deepEqual(await local(secondDevice, 'our-trip-cast-v1'), cast)
    assert.equal((await local(secondDevice, 'our-trip-v1')).travelXp, 145)
    assert.deepEqual((await local(secondDevice, 'our-trip-v1')).friends, game.friends)
    assert.deepEqual((await local(secondDevice, 'our-trip-notes')).house.marks, expected.marks)
    await secondDevice.close()
    console.log('independent session restored before pairing')
    const partner = await page()
    const peer = (
      await post(partner, 'account', {
        action: 'register',
        name: 'othertrial',
        password,
        betaKey: betaKey('othertrial'),
      })
    ).user.id
    const { room } = await post(p, 'pair', {
      action: 'create',
      userId,
      room: null,
      role: 1,
      profile: cast[1],
    })
    const { invite } = await post(p, 'pair', { action: 'sync', userId, room })
    await post(partner, 'pair', { action: 'join', userId: peer, room: null, code: invite })
    assert.equal(
      (await client.query('select count(*) from rooms where id=$1 and second is not null', [room])).rows[0]
        .count,
      '1',
    )
    assert.equal((await post(partner, 'space', { action: 'readProgress', userId: peer })).value, null)
    await post(p, 'account', { action: 'leave', userId, room, name, password })
    const again = await post(setup, 'account', { action: 'login', name, password })
    assert.equal(again.user.room, null)
    assert.deepEqual(await read(setup), expected)
    console.log('two members joined, leave, re-login before restart passed')
    await partner.close()
    await p.reload()
    await p.getByRole('button', { name: '전체 메뉴', exact: true }).click()
    await click(p, '커플 공간')
    await click(p, '로그인')
    await p.getByLabel('아이디', { exact: true }).fill('othertrial')
    await p.locator('input[type=password]').last().fill(password)
    await click(p, '로그인하고 이어가기')
    const peerPanel = await panel(p)
    assert.equal(await peerPanel.getByText('이 기기 진행도 가져오기').count(), 0)
    assert.equal((await post(p, 'space', { action: 'readProgress', userId: peer })).value.xp, 0)
    assert.deepEqual(await original(), before)
    console.log('same browser, different login: source excluded')
    await p.close()
    await setup.close()
    await stop()
    await restart()
    await start()
    const other = await page(1366)
    await post(other, 'account', { action: 'login', name, password })
    await other.addInitScript((seed) => {
      localStorage.setItem('our-trip-profiles', JSON.stringify({ somebody: '' }))
      for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, JSON.stringify(v))
    }, seed)
    await other.goto(origin + '/#travel')
    await other.getByRole('button', { name: /^(내 )?다이어리$/ }).click()
    await click(other, '둘이 쓰기')
    const second = await panel(other)
    assert.equal(await second.getByText('이 기기 진행도 가져오기').count(), 0)
    assert.deepEqual(await read(other), expected)
    assert.deepEqual(await local(other, 'our-trip-cast-v1'), cast)
    assert.equal((await local(other, 'our-trip-v1')).travelXp, 145)
    assert.deepEqual((await local(other, 'our-trip-v1')).friends, game.friends)
    assert.deepEqual((await local(other, 'our-trip-notes')).house.marks, expected.marks)
    await other.screenshot({ path: '.artifacts/guest-desktop.png' })
    assert.deepEqual(errors, [])
    console.log(
      'PG persisted after relationship leave, app restart, independent desktop login, owned guest excluded',
    )
  } finally {
    await browser.close()
    await stop()
  }
})
