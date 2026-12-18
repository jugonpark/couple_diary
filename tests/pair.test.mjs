import { image as testWebp } from './betaFixtures.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { unlinkSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { createPairService } from '../server/pair.ts'
import { validEntry } from '../src/pair.ts'
const entry = { kind: '일기', text: '오늘은 벚꽃 공원', time: '', day: '2026.12.13' }
test('pre-profile SQLite rooms retain member tokens, entries and saved photos', () => {
  const file = join(tmpdir(), randomUUID() + '.sqlite')
  let service = createPairService(file)
  try {
    const a = service.execute({ action: 'create', role: 0 }).token
    const code = service.execute({ action: 'sync', token: a }).invite
    const b = service.execute({ action: 'join', code }).token
    const original = service.execute({
      action: 'write',
      token: a,
      entry: { ...entry, kind: '사진', image: testWebp },
    }).entries
    service.close()
    const legacy = new DatabaseSync(file)
    legacy.exec('DROP TABLE profiles')
    legacy.close()
    service = createPairService(file)
    const restored = service.execute({ action: 'sync', token: b })
    assert.deepEqual(
      restored.profiles.map((p) => p.species),
      ['bear', 'raccoon'],
    )
    assert.deepEqual(restored.entries, original)
    service.execute({
      action: 'profile',
      token: a,
      profile: { species: 'raccoon', nickname: '달', personality: '차분한' },
    })
    assert.deepEqual(service.execute({ action: 'sync', token: b }).entries, original)
  } finally {
    service.close()
    unlinkSync(file)
  }
})
test('date and appointment validation', () => {
  assert.equal(validEntry(entry), true)
  assert.equal(validEntry({ ...entry, day: '2026.02.29' }), false)
  assert.equal(validEntry({ ...entry, kind: '약속', time: '24:45' }), false)
})
test('one invite, two roles, private rooms, author ownership, persistence after reopen', () => {
  const file = join(tmpdir(), randomUUID() + '.sqlite')
  let service = createPairService(file)
  const action = (token, action = 'sync', data = {}) => service.execute({ token, action, ...data })
  try {
    const a = action(null, 'create', { role: 1 }).token
    const code = action(a).invite
    const b = action(null, 'join', { code }).token
    assert.equal(action(a).role, 1)
    assert.equal(action(b).role, 0)
    assert.throws(() => action(null, 'join', { code }))
    assert.equal(action(a).invite, '')
    const written = action(a, 'write', { entry })
    const saved = written.entries[0]
    assert.equal(saved.author, 1)
    assert.deepEqual(
      action(a).profiles.map((p) => p.species),
      ['bear', 'raccoon'],
    )
    const profile = { species: 'bear', nickname: '도토리', personality: '활발한' }
    assert.throws(() => action(a, 'profile', { profile: { ...profile, nickname: '  ' } }))
    assert.throws(() => action(a, 'profile', { profile: { ...profile, species: 'unknown' } }))
    assert.throws(() => action(a, 'profile', { profile: { ...profile, personality: 'unknown' } }))
    action(a, 'profile', { role: 0, profile })
    const shared = action(b, 'sync', { revision: written.revision })
    assert.equal(shared.entries, undefined)
    assert.deepEqual(shared.profiles[1], profile)
    assert.equal(shared.profiles[0].nickname, '곰')
    assert.equal(action(a).role, 1)
    assert.equal(
      action(a, 'write', { id: saved.id, entry: { ...entry, text: '새 이름' } }).entries[0].author,
      1,
    )
    action(a, 'write', { id: saved.id, entry })
    assert.throws(() => action(b, 'delete', { id: saved.id }))
    assert.throws(() => action(b, 'write', { id: saved.id, entry }))
    const other = action(null, 'create', { role: 1 }).token
    assert.equal(action(other).entries.length, 0)
    assert.equal(action(other).profiles[1].species, 'raccoon')
    assert.throws(() => action(other, 'delete', { id: saved.id }))
    assert.deepEqual(action(b, 'move', { stage: 0, point: [-1.6, 1] }).positions[1], action(a).positions[1])
    assert.ok(action(a, 'hug').hug)
    action(b, 'trip')
    service.close()
    service = createPairService(file)
    assert.equal(action(b).stage, 1)
    assert.deepEqual(action(a).profiles[1], profile)
    assert.equal(action(b).entries[0].text, entry.text)
    action(a, 'delete', { id: saved.id })
    assert.equal(action(b).entries.length, 0)
  } finally {
    service.close()
    unlinkSync(file)
  }
})
