import { image as testWebp } from './betaFixtures.mjs'
import { skyEvents, moonPath } from '../src/travel/skyEvents.ts'
import { skies, skySeason, focused, scopeSpot } from '../src/travel/starAtlas.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPairService } from '../server/pair.ts'
import { calendar } from '../src/seasonPass.ts'
import { initial, wallet } from '../src/game.ts'
import { dressed, starRibbon, itemById } from '../src/shop/wardrobe.ts'
import { acting, sceneAt } from '../src/moments.ts'
import { defaultProfiles } from '../src/pair.ts'

test('daily prize, weekly reset, outfit and secret island follow server progress', (t) => {
  let now = Date.parse('2026-12-07T03:00:00Z')
  t.mock.method(Date, 'now', () => now)
  const service = createPairService(':memory:')
  t.after(() => service.close())
  const run = (token, action = 'sync', fields = {}) => service.execute({ token, action, ...fields })
  const a = run(null, 'create', { role: 0 }).token
  assert.throws(() => run(a, 'claimPrize', { prize: 'attendance' }))
  const b = run(null, 'join', { code: run(a).invite }).token
  const claim = (prize, token = a, answerDay = run(token).daily.today.day) =>
    run(token, 'claimPrize', { prize, answerDay })
  assert.throws(() => claim('attendance'))
  for (const token of [a, b]) run(token, 'sync', { wallet: wallet(initial(now)) })
  assert.throws(() => claim('week'))
  assert.throws(() => claim('quest'))
  assert.throws(() => claim('bogus'))
  assert.throws(() => run(a, 'wearRibbon', { ribbon: true }))
  assert.throws(() => run(a, 'lightStar', { light: 0 }))
  assert.throws(() => run(a, 'moment', { stage: 0, moment: 'starlight' }), /친밀도/)
  assert.throws(() => run(a, 'sync', { beacon: { x: 0, z: 2, deck: false } }))
  assert.equal(run(a, 'sync', { tripStop: 3 }).rewards.stamps, 0)
  assert.equal(run(a, 'sync', { tripStop: 0, beacon: null }).rewards.stamps, 1)
  const redeem = (token, milestone) => run(token, 'redeemPassport', { milestone })
  assert.throws(() => redeem(b, 0))
  assert.equal(run(b, 'sync', { tripStop: 1 }).rewards.stamps, 3)
  assert.equal(redeem(b, 0).wallet.earned, 25)
  assert.equal(redeem(b, 0).wallet.earned, 25)
  assert.equal(run(a).rewards.redeemed, 0)
  assert.equal(run(a, 'sync', { tripStop: 2 }).rewards.stamps, 7)
  assert.throws(() => redeem(b, 1))
  let prev = ''
  for (let i = 0; i < 12; i++) {
    const answerDay = run(a).daily.today.day
    const task = calendar(answerDay).quest.key
    assert.notEqual(task, prev)
    prev = task
    assert.equal(claim('attendance').wallet.earned, claim('attendance').wallet.earned)
    if (!i) assert.equal(claim('attendance', b).wallet.earned, 30)
    for (const token of [a, b]) run(token, 'answerDay', { answerDay, answer: '같이 걷자' })
    const state = run(a)
    assert.equal(state.rewards.count, (i % 7) + 1)
    assert.equal(state.rewards.done, task === 'daily:question')
    if (state.rewards.done) {
      assert.equal(claim('quest').wallet.earned, state.wallet.earned + 15)
      assert.equal(claim('quest').wallet.earned, state.wallet.earned + 15)
    }
    if (i % 7 === 4) {
      const before = run(a).wallet.earned
      assert.equal(claim('week').wallet.earned, before + 40)
      assert.equal(claim('week').wallet.earned, before + 40)
      assert.equal(run(b).rewards.claimed.week, false)
    }
    if (i === 7) assert.throws(() => claim('week'))
    if (i === 2) {
      for (const token of [a, b]) run(token, 'sync', { walking: true })
      const p = run(a, 'moment', { stage: 0, moment: 'starlight' })
      assert.equal(p.proposal.name, 'starlight')
      run(a, 'withdraw', { id: p.proposal.id })
    }
    if (i === 5) assert.deepEqual(run(a, 'wearRibbon', { ribbon: true }).rewards.ribbons, [true, false])
    if (i === 8) assert.equal(run(a, 'lightStar', { light: 0 }).rewards.lights, 1)
    now += 86400000
    assert.throws(() => claim('attendance', a, answerDay))
  }
  assert.deepEqual(run(b, 'wearRibbon', { ribbon: true }).rewards.ribbons, [true, true])
  assert.deepEqual(run(a, 'wearRibbon', { ribbon: false }).rewards.ribbons, [false, true])
  assert.throws(() => run(a, 'lightStar', { light: 1 }))
  assert.throws(() => run(a, 'lightStar', { light: 6 }))
  for (const light of [0, 2, 4, 1, 3, 5, 5]) run(light % 2 ? b : a, 'lightStar', { light })
  const beacon = { x: 0.3, z: 1, deck: true }
  assert.throws(() => run(a, 'sync', { beacon: { ...beacon, x: 10 } }))
  run(a, 'sync', { beacon })
  assert.deepEqual(run(b).rewards.companion, beacon)
  assert.throws(() => run(b, 'meteor'))
  assert.ok(run(a, 'meteor').rewards.meteor)
  assert.ok(run(b).rewards.meteor)
  assert.equal(run(b).rewards.stamps, 15)
  const balance = run(b).wallet.earned
  for (let j = 0; j < 2; j++) assert.equal(redeem(b, 1).wallet.earned, balance + 80)
  assert.equal(run(a).rewards.redeemed, 0)
  now += 9000
  assert.equal(run(b).rewards.companion, undefined)
  assert.equal(run(a).rewards.lights, 63)
  assert.equal(run(b).entries.filter((e) => e.text.includes('등대섬')).length, 1)
  const view = (token, event) => run(token, 'sync', { beacon: { ...beacon, event } })
  const print = (eventId) =>
    run(a, 'write', {
      eventId,
      entry: {
        kind: '사진',
        image: testWebp,
        text: '같이 본 행성',
        time: '',
        day: '2000.01.01',
      },
    })
  const idNight = '2026-12-24'
  view(a, idNight)
  assert.throws(() => print(idNight), /같은 천문/)
  view(b, '2026-03-03')
  assert.throws(() => print(idNight), /같은 천문/)
  assert.deepEqual(run(a).rewards.collection, [])
  const project = (token, item) => run(token, 'skyLamp', { item }).rewards.projection
  assert.throws(() => project(a, idNight), /도감/)
  view(b, idNight)
  assert.deepEqual(view(a, idNight).rewards.collection, [{ event: idNight, day: '2026-12-19' }])
  assert.equal(project(a, idNight), idNight)
  assert.equal(run(b).rewards.projection, idNight)
  assert.equal(project(b, ''), '')
  assert.throws(() => print('unknown'), /같은 천문/)
  const shot = print(idNight).entries.find((e) => e.text.includes('같이 본 행성'))
  assert.equal(shot.day, '2026.12.19')
  assert.match(shot.text, /슈퍼문.*미리보기/)
  now += 10000
  assert.throws(() => print(idNight), /같은 천문/)
  const seal = (token, note, wishRound = 1) => run(token, 'sealWish', { note, wishRound })
  const reveal = (token) => run(token, 'openWishes', { wishRound: 1 })
  assert.throws(() => seal(a, '산책'))
  run(a, 'sync', { beacon })
  assert.throws(() => seal(a, '   '))
  assert.throws(() => seal(a, '달'.repeat(241)))
  assert.equal(seal(a, '첫눈에 약속').rewards.wish.mine, '첫눈에 약속')
  assert.throws(() => seal(a, '변경'))
  assert.throws(() => reveal(a))
  now += 86400000
  assert.ok(!JSON.stringify(run(b, 'sync', { beacon })).includes('첫눈에 약속'))
  assert.ok(!JSON.stringify(seal(b, '둘만의 숲길')).includes('첫눈에 약속'))
  assert.ok(!JSON.stringify(run(a, 'sync', { beacon })).includes('둘만의 숲길'))
  const id = reveal(b).rewards.wish.memory
  assert.ok(id)
  assert.equal(reveal(a).rewards.wish.memory, id)
  const memories = run(a).entries.filter((e) => e.text.includes('첫눈에 약속'))
  assert.equal(memories.length, 1)
  assert.ok(memories[0].text.includes('둘만의 숲길'))
  assert.throws(() => seal(a, '재시도'))
  assert.equal(seal(a, '여름 여행', 2).rewards.wish.round, 2)
  assert.throws(() => reveal(b))
  const atlas = skies[skySeason(run(a).rewards.day)]
  const record = (token, skyAim) => run(token, 'discoverStar', { skyAim, starId: skyAim.id })
  assert.throws(() => record(a, atlas[0]))
  const stand = (token) => run(token, 'sync', { beacon: { ...scopeSpot, deck: true } })
  stand(a)
  assert.throws(() => record(a, skies.봄[0]))
  assert.throws(() => record(a, { x: 0, y: 0 }))
  assert.throws(() => record(a, { x: NaN, y: atlas[0].y }))
  assert.throws(() => project(a, atlas[0].id), /도감/)
  for (const s of atlas) record(a, s)
  assert.equal(project(b, atlas[0].id), atlas[0].id)
  assert.equal(record(a, atlas[0]).rewards.discoveries.length, 6)
  assert.equal(run(b).rewards.discoveries.length, 6)
  now += 86400000
  assert.throws(() => record(a, atlas[1]))
  stand(b)
  for (const s of atlas) record(b, s)
  assert.equal(record(b, atlas[1]).rewards.discoveries.length, 12)
  assert.equal(run(a).entries.filter((e) => e.text.includes('우리 둘의 별자리 도감')).length, 1)
  now = Date.parse('2026-12-23T15:00:00Z')
  view(a, idNight)
  assert.deepEqual(view(b, idNight).rewards.collection, [{ event: idNight, day: idNight }])
  now = Date.parse('2027-02-28T15:00:00Z')
  stand(a)
  stand(b)
  assert.throws(() => record(a, atlas[0]))
  for (const s of skies.봄) for (const member of [a, b]) record(member, s)
  assert.equal(run(b).rewards.discoveries.length, 24)
  assert.equal(run(a).entries.filter((e) => e.text.includes('우리 둘의 별자리 도감')).length, 2)
})
test('a matching cape overrides only the displayed neck slot, star greeting jumps together', () => {
  const mask = itemById('scarf').flag | itemById('beret').flag
  const base = [mask, 0]
  assert.deepEqual(dressed(base, [true, false]), [starRibbon.flag | 1, 0])
  assert.deepEqual(dressed(base, [false, false]), [mask, 0])
  const frame = sceneAt('starlight', 3.77, 0, defaultProfiles(), 0)
  assert.ok(acting(frame, 0).lift > 0.3)
  assert.equal(acting(frame, 1).pose, 'heart')
})

import { upcoming, medals } from '../src/travel/skyBook.ts'
test('sky reminders include both nights and badges distinguish preview from event day', () => {
  assert.equal(upcoming('2026-12-16').days, 8)
  assert.equal(upcoming('2029-01-01').days, 0)
  assert.equal(upcoming('2100-01-01'), undefined)
  const count = (day) => medals([{ event: '2026-12-24', day }], []).map((b) => b.count)
  assert.deepEqual(count('2026-12-16'), [1, 1, 0, 0])
  assert.deepEqual(count('2026-12-24'), [1, 1, 1, 0])
})
test('seasonal charts and Korean evening events cover all months', () => {
  const ids = new Set()
  for (let m = 1; m <= 12; m++) {
    const day = '2026-' + String(m).padStart(2, '0') + '-01'
    assert.equal(skySeason(day), '겨울 겨울 봄 봄 봄 여름 여름 여름 가을 가을 가을 겨울'.split(' ')[m - 1])
    for (const star of skies[skySeason(day)]) {
      ids.add(star.id)
      assert.equal(focused(star, day), star)
      assert.ok(star.lines.length)
    }
  }
  assert.equal(ids.size, 24)
  assert.equal(skyEvents('2026-12-14').shower, '쌍둥이자리 유성우')
  assert.equal(skyEvents('2026-08-12').shower, '페르세우스자리 유성우')
  assert.equal(skyEvents('2026-03-11').shower, null)
  assert.ok(skyEvents('2026-12-31').upcoming.includes('1월 3일'))
  assert.equal(skyEvents('2000-01-06').special, '달 없는 밤')
  assert.equal(skyEvents('2000-01-21').special, '보름달의 밤')
  assert.notEqual(moonPath(0.25), moonPath(0.75))
})

import { calendar as nights, featured, periodOf } from '../src/travel/celestial.ts'
test('KST event calendar distinguishes both nights across a year boundary and never repeats by month/day', () => {
  assert.equal(new Set(nights.map((n) => n.day)).size, nights.length)
  const event = featured('2028-12-31')
  assert.equal(event.title, '새해맞이 개기월식')
  assert.equal(featured('2029-01-01'), event)
  assert.equal(periodOf(event, '2029-01-01'), '오늘의 관측')
  assert.equal(periodOf(event, '2029-12-31'), '다시보기')
  assert.equal(periodOf(event, '2028-12-30'), '미리보기')
  assert.equal(featured('2027-02-21').body, 'penumbra')
  assert.equal(featured('2030-06-01').body, 'partialSun')
})
