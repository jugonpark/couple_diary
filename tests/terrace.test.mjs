import test from 'node:test'
import assert from 'node:assert/strict'
import { createPairService } from '../server/pair.ts'
import { seasonAt } from '../src/garden/gardenLife.ts'
import { weatherAt } from '../src/travel/weather.ts'
import { plazas } from '../src/travel/nearby.ts'
import { coastRadius } from '../src/travel/travelCoast.ts'
import { limit } from '../src/pair.ts'
test('서울 날짜에 맞춰 사계절과 3시간 단위의 게임 날씨가 결정된다', () => {
  for (const [i, season] of ['봄', '여름', '가을', '겨울'].entries()) {
    const at = Date.UTC(2026, i * 3 + 2, 1) - 9 * 3600000
    assert.equal(seasonAt(at), season)
    assert.equal(weatherAt(at, season), weatherAt(at + 10800000 - 1, season))
    const kinds = new Set(Array.from({ length: 80 }, (_, j) => weatherAt(at + j * 10800000, season)))
    assert.deepEqual(kinds, new Set(['맑음', '흐림', season === '겨울' ? '눈' : '비']))
  }
})
test('새 광장과 양쪽 산책로는 맵 안의 마른 땅이다', () => {
  for (let stage = 0; stage < 3; stage++) {
    assert.deepEqual(limit([-0.69, 4.42], stage), [-0.69, 4.42])
    assert.deepEqual(limit([-4.5, 0], stage), [-4.5, 0])
    for (let i = -8; i <= 8; i++)
      for (let j = -8; j <= 8; j++) {
        const [u, v] = limit([i, j], stage)
        const shore = coastRadius(['park', 'river', 'beach'][stage], Math.atan2(v, u))
        assert.ok(Math.hypot(u, v) < shore - 0.5)
      }
  }
})
test('커플은 광장에서만 해당 여행지의 특별 활동을 서로 제안하고 수락한다', () => {
  const service = createPairService(':memory:')
  try {
    let stage = 0
    const run = (token, action = 'sync', extra = {}) => service.execute({ token, action, stage, ...extra })
    const a = run(null, 'create', { role: 0 }).token,
      b = run(null, 'join', { code: run(a).invite }).token
    for (const member of [a, b]) run(member, 'sync', { walking: true })
    for (const { moment } of plazas) {
      const invite = () => run(a, 'moment', { moment, nearby: true })
      assert.throws(invite)
      run(a, 'move', { point: [-0.69, 4.42] })
      run(b, 'move', { point: [0.69, 4.42] })
      const id = invite().proposal.id
      assert.equal(run(b, 'accept', { id }).moment.name, moment)
      run(a, 'move', { point: [0, 0] })
      run(a, 'trip')
      stage++
    }
  } finally {
    service.close()
  }
})
