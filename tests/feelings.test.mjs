import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaultProfiles } from '../src/pair.ts'
import { feeling, destinationFor, surprise } from '../src/feelings.ts'
import { createPairService } from '../server/pair.ts'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'
import { unlinkSync } from 'node:fs'
const profiles = defaultProfiles()
test('장소, 오늘의 기분, 돌봄과 밤의 우선순위', () => {
  const [bear, raccoon] = profiles
  assert.equal(feeling(bear, 2, 'night', '', false).mood, 'bright')
  assert.equal(feeling(bear, 2, 'day', '위로', true).mood, 'gentle')
  assert.equal(feeling(raccoon, 0, 'night', '', false).mood, 'sleepy')
  assert.equal(feeling(raccoon, 0, 'night', '', false, 'pet').mood, 'fond')
  assert.equal(destinationFor(bear, 0, 0), null)
  assert.ok(destinationFor(bear, 2, 0))
})
test('기념일 전후 날짜, 해마다 바뀌는 선물', () => {
  const tree = { date: '2024-02-29', name: '우리' }
  assert.equal(surprise(tree, '2023-02-28', profiles), null)
  assert.equal(surprise(tree, '2024-03-01', profiles), null)
  assert.equal(surprise(tree, '2028-02-29', profiles).title, '4주년')
  assert.notEqual(
    surprise({ ...tree, date: '2024-03-01' }, '2025-03-01', profiles).token,
    surprise(tree, '2024-02-29', profiles).token,
  )
})
test('서울 기념일에만 공동 선물을 열고 양쪽이 요청해도 한 건만 저장한다', (t) => {
  let now = Date.parse('2026-12-13T15:01:00Z')
  t.mock.method(Date, 'now', () => now)
  const file = join(tmpdir(), randomUUID() + '.sqlite')
  const service = createPairService(file)
  try {
    const run = (token, action = 'sync', extra = {}) => service.execute({ token, action, ...extra })
    const a = run(null, 'create', { role: 0 }).token
    const b = run(null, 'join', { code: run(a).invite }).token
    assert.throws(() => run(a, 'anniversary'))
    run(a, 'sync', { gardening: true })
    run(a, 'gardenLife', { change: { type: 'tree', name: '하루', date: '2025-12-14', edit: false } })
    run(a, 'anniversary')
    run(b, 'anniversary')
    const gifts = run(a).entries.filter((e) => e.id.startsWith('anniversary-'))
    assert.equal(gifts.length, 1)
    assert.match(gifts[0].text, /1주년/)
    now += 86400000
    assert.throws(() => run(b, 'anniversary'))
  } finally {
    service.close()
    unlinkSync(file)
  }
})
