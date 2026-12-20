import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newHome, changeHome, routine, readHome } from '../src/home/home.ts'
import { readDiary } from '../src/garden/flowers.ts'
import { createPairService } from '../server/pair.ts'
import { defaultProfiles } from '../src/pair.ts'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'
import { unlinkSync } from 'node:fs'

test('기존 달력, 취향과 기분에 맞춘 생활, 잘못된 배치 거절', () => {
  const original = readDiary(JSON.stringify([{ text: '옛날 기록' }]))
  assert.equal(original.entries[0].text, '옛날 기록')
  const home = readHome(original.house)
  assert.deepEqual(home, newHome())
  const [a, b] = defaultProfiles()
  assert.equal(routine(a, 'sleepy', 0, null), 'bed')
  assert.equal(routine(b, 'gentle', 0, null), 'windowSeat')
  assert.notEqual(routine(a, 'bright', 1, null), routine(b, 'bright', 1, null))
  for (const change of [
    { type: 'act', value: 'stove' },
    { type: 'cook', recipe: 'unknown' },
    { type: 'theme', value: 'constructor' },
    { type: 'swap', a: 'bed', b: 'table', from: 1, to: 4 },
  ])
    assert.throws(() => changeHome(home, change, 0, 100))
})
test('두 구성원의 배치·활동 유지와 요리 중복 저장 방지', (t) => {
  let now = Date.now()
  t.mock.method(Date, 'now', () => now)
  const file = join(tmpdir(), randomUUID() + '.sqlite')
  let service = createPairService(file)
  try {
    const run = (token, action = 'sync', extra = {}) => service.execute({ token, action, ...extra })
    const a = run(null, 'create', { role: 0 }).token,
      b = run(null, 'join', { code: run(a).invite }).token
    const c = run(null, 'create', { role: 0 }).token
    const act = (token, houseChange) => run(token, 'house', { houseChange })
    const swap = { type: 'swap', a: 'bed', b: 'windowSeat', from: 2, to: 1 }
    act(a, swap)
    assert.throws(() => act(b, swap))
    act(b, { type: 'theme', value: 'mint' })
    act(b, { type: 'act', value: 'bed' })
    act(a, { type: 'act', value: 'windowSeat' })
    assert.deepEqual(run(b).house.activities, ['windowSeat', 'bed'])
    const start = now
    act(a, { type: 'cook', recipe: 'gambas' })
    assert.throws(() => act(b, { type: 'cook', recipe: 'camp-platter' }))
    assert.throws(() => act(a, { type: 'join', start }))
    act(b, { type: 'join', start })
    assert.equal(run(a).house.cooking.end, start + 6000)
    assert.throws(() => act(a, { type: 'serve', start }))
    now += 6100
    act(a, { type: 'serve', start })
    assert.throws(() => act(b, { type: 'serve', start }))
    service.close()
    service = createPairService(file)
    assert.equal(run(a).house.layout[1], 'bed')
    assert.equal(run(b).house.theme, 'mint')
    assert.equal(run(a).entries.length, 1)
    assert.deepEqual(run(c).house, newHome())
    assert.equal(run(c).entries.length, 0)
  } finally {
    service.close()
    unlinkSync(file)
  }
})
