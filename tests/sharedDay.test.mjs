import { image as testWebp } from './betaFixtures.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { unlinkSync } from 'node:fs'
import { createPairService } from '../server/pair.ts'
import { progress } from '../src/daily.ts'

test('only the author can read a sealed answer, including after restart and midnight in Seoul', (t) => {
  let now = Date.parse('2026-12-15T14:59:55Z')
  t.mock.method(Date, 'now', () => now)
  const file = join(tmpdir(), randomUUID() + '.sqlite')
  let s = createPairService(file)
  try {
    const run = (token, action = 'sync', data = {}) => s.execute({ token, action, ...data })
    const a = run(null, 'create', { role: 1 }).token
    const answerDay = run(a).daily.today.day
    assert.equal(answerDay, '2026-12-15')
    const send = (token, answer) => run(token, 'answerDay', { answerDay, answer, role: 1 })
    const secret = '너만을 위한 작은 편지'
    assert.throws(() => send(a, secret))
    const b = run(null, 'join', { code: run(a).invite }).token
    for (const x of [null, '    ', 'x'.repeat(241), {}]) assert.throws(() => send(b, x))
    const first = send(a, secret)
    assert.equal(first.entries.length, 0)
    assert.equal(first.daily.today.mine, secret)
    assert.throws(() => send(a, '바꿔치기'))
    assert.equal(run(b).daily.today.partnerReady, true)
    assert.ok(!JSON.stringify(run(b)).includes(secret))
    s.close()
    s = createPairService(file)
    now += 10000
    const next = run(b)
    assert.equal(next.daily.today.day, '2026-12-16')
    assert.notEqual(next.daily.today.prompt, first.daily.today.prompt)
    assert.ok(!JSON.stringify(next).includes(secret))
    assert.equal(run(a).daily.yesterday.mine, secret)
    const reply = send(b, '나도 고마워')
    assert.equal(reply.daily.yesterday.partner, secret)
    assert.equal(reply.daily.yesterday.memory, reply.entries[0].id)
    assert.equal(reply.entries[0].day, '2026.12.15')
    assert.equal(progress(reply.daily), 0)
    assert.equal(send(a, secret).entries.length, 1)
    assert.equal(send(b, '나도 고마워').bond.total, 1)
    for (const action of ['write', 'delete', 'reply'])
      assert.throws(() => run(b, action, { id: reply.entries[0].id, entry: reply.entries[0], reply: 'x' }))
    const stranger = run(null, 'create', { role: 0 }).token
    assert.ok(!JSON.stringify(run(stranger)).includes(secret))
    now += 86400000
    assert.throws(() => send(a, secret))
    assert.equal(run(b).entries.length, 1)
  } finally {
    s.close()
    unlinkSync(file)
  }
})
test('three independent missions credit once each, and solo photos do not count', () => {
  const s = createPairService(':memory:')
  try {
    const run = (token, action = 'sync', data = {}) => s.execute({ token, action, ...data })
    const a = run(null, 'create', { role: 0 }).token
    const b = run(null, 'join', { code: run(a).invite }).token
    const day = run(a).daily.today.day
    const photo = () =>
      run(b, 'write', {
        entry: {
          kind: '사진',
          day: day.replaceAll('-', '.'),
          time: '',
          text: '산책',
          image: testWebp,
        },
      })
    assert.equal(photo().daily.photo, false)
    run(a, 'sync', { walking: true })
    run(b, 'sync', { walking: true })
    assert.equal(photo().daily.photo, true)
    assert.equal(photo().bond.total, 1)
    const plantId = run(a, 'plant', { flowerId: 'lavender' }).garden.id
    assert.throws(() => run(a, 'water', { plantId }))
    assert.equal(run(b, 'water', { plantId }).daily.water, true)
    assert.throws(() => run(b, 'water', { plantId }))
    for (const token of [a, b]) run(token, 'answerDay', { answerDay: day, answer: '반가워' })
    for (const token of [a, b]) {
      const p = run(token)
      assert.equal(progress(p.daily), 3)
      assert.deepEqual(p.bond, { total: 3, today: [] })
    }
  } finally {
    s.close()
  }
})
