import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createPairService } from '../server/pair.ts'
import { newHome, changeHome } from '../src/home/home.ts'
import { bottleName, choosePart, publicRoom } from '../src/spaces.ts'
test('유리병 9종 · 순서 무관, 중복 요청과 잘못된 재료', () => {
  const names = new Set()
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++) {
      const half = choosePart([null, null], 1, j)
      assert.equal(bottleName(half), null)
      const both = choosePart(half, 0, i)
      assert.deepEqual(choosePart(choosePart([null, null], 0, i), 1, j), both)
      assert.deepEqual(choosePart(both, 1, j), both)
      assert.throws(() => choosePart(both, 1, (j + 1) % 3))
      names.add(bottleName(both))
    }
  assert.equal(names.size, 9)
  assert.throws(() => choosePart([null, null], 0, 3))
})
test('마당과 벽지만 공개, 편집 및 철회 후 접근 거부, 서버 재시작 후 시간차 제작', () => {
  const dir = mkdtempSync(join(tmpdir(), 'trip-space-')),
    file = join(dir, 'room.sqlite')
  let db = createPairService(file)
  try {
    const run = (token, action = 'sync', params = {}) => db.execute({ token, action, ...params })
    const a = run(null, 'create', { role: 0 }).token,
      b = run(null, 'join', { code: run(a).invite }).token
    const act = (token, kind, extra = {}) => run(token, 'space', { space: { kind, ...extra } })
    const home = changeHome(newHome(), { type: 'yard', index: 2 }, 0, Date.now()).home
    assert.equal(home.yard, 7)
    assert.throws(() => act(b, 'mood', { value: 4 }))
    act(b, 'mood', { value: 2 })
    assert.equal(run(a).spaces.partnerMood, 2)
    assert.equal(run(b).spaces.mood, 2)
    assert.throws(() => act(b, 'visit'))
    act(a, 'publish', { view: { ...home, messages: [{ text: '비공개' }], entries: ['일기'] } })
    assert.deepEqual(
      JSON.parse(JSON.stringify(act(b, 'visit').spaces.guestRoom)),
      JSON.parse(JSON.stringify(publicRoom(home, 1))),
    )
    assert.throws(() => act(b, 'publish', { ownerId: 'a', view: newHome() }))
    assert.throws(() => act(b, 'edit'))
    assert.throws(() => act(b, 'mail', { text: ' ', gift: 0 }))
    assert.throws(() => act(b, 'mail', { text: '안녕', gift: 3 }))
    act(b, 'mail', { text: ' 잘 자 ', gift: 2 })
    assert.equal(run(b).spaces.mail.length, 0)
    assert.equal(run(a).spaces.mail[0].text, '잘 자')
    act(b, 'greet')
    assert.ok(run(a).spaces.greeting)
    const news = run(a).spaces.arrivals
    assert.deepEqual(
      news.map((n) => n.kind),
      ['greet', 'mail'],
    )
    assert.equal(run(b).spaces.arrivals.length, 0)
    act(a, 'seen', { through: news[1].id })
    assert.deepEqual(
      run(a).spaces.arrivals.map((n) => n.seen),
      [0, 1],
    )
    act(a, 'hide')
    assert.throws(() => act(b, 'greet'))
    assert.throws(() => act(b, 'mail', { text: '안녕', gift: 0 }))
    assert.equal(run(b).spaces.guestRoom, null)
    const pick = (token, value) => run(token, 'souvenirPick', { spotId: 'beach', pick: value })
    assert.throws(() => pick(a, 'mini-lighthouse'))
    pick(b, 'mini-lighthouse')
    db.close()
    db = createPairService(file)
    assert.equal(run(a).spaces.mail[0].gift, 2)
    assert.equal(run(a).spaces.partnerMood, 2)
    assert.equal(run(a).spaces.arrivals[0].kind, 'bottle')
    assert.equal(bottleName(pick(a, 'sea-glass').spaces.bottle), '바다유리 등대병')
    assert.throws(() => pick(b, 'cork-letter'))
    assert.equal(run(b).souvenirs[0].resultId, 'sea-glass+mini-lighthouse')
  } finally {
    db.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('마당 소품 위치와 회전 · 동시 변경, 충돌, 산책길 및 공개 필드 검사', () => {
  const move = (h, spot, revision = 0) =>
    changeHome(h, { type: 'yard', index: 2, spot, revision }, 0, Date.now()).home
  const pose = { x: 3, z: 7, turn: 1 }
  const next = move(newHome(), { ...pose, private: '숨김' })
  assert.deepEqual(publicRoom(next).yardSpots[2], pose)
  assert.throws(() => move(next, pose))
  for (const bad of [{ x: 0 }, { z: 23 }, { turn: 4 }, { x: -2.15, z: 6.3 }, { x: NaN }])
    assert.throws(() => move(next, { ...pose, ...bad }, 1))
})
