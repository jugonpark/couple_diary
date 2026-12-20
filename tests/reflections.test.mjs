import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPairService } from '../server/pair.ts'
import { validEntry, defaultProfiles } from '../src/pair.ts'
import { hearts } from '../src/reflections.ts'
import { thought } from '../src/remember.ts'
import { readDiary } from '../src/garden/flowers.ts'

const entry = { kind: '일기', text: '', mood: '피곤', time: '', day: '2026.12.14', author: 0 }
test('nine feelings work without text, vary per character and respect explicit mood', () => {
  const [bear, raccoon] = defaultProfiles()
  assert.equal(Object.keys(hearts).length, 9)
  for (const mood of Object.keys(hearts)) {
    const e = { ...entry, mood }
    assert.ok(validEntry(e))
    assert.notEqual(thought(e, bear).line, thought(e, raccoon).line)
    assert.equal(thought({ ...e, text: '속상했어' }, bear).line, thought(e, bear).line)
  }
  for (const mood of [null, undefined, 0, 'toString', 'unknown']) assert.ok(!validEntry({ ...entry, mood }))
  assert.ok(!validEntry({ ...entry, kind: '약속', text: '나들이' }))
  const old = { kind: '일기', time: '', day: entry.day, text: '기존 글', author: 0 }
  assert.deepEqual(readDiary(JSON.stringify([old])).entries, [old])
})
test('only the other room member may reply, author edits retain the reply', () => {
  const s = createPairService(':memory:')
  try {
    const exec = (token, action = 'sync', extra = {}) => s.execute({ token, action, ...extra })
    const a = exec(undefined, 'create', { role: 0 }).token
    const b = exec(undefined, 'join', { code: exec(a).invite }).token
    const c = exec(undefined, 'create', { role: 1 }).token
    const first = exec(a, 'write', { entry: { ...entry, reply: 'forged' } })
    const { id, reply } = first.entries[0]
    assert.equal(reply, null)
    const respond = (token, reply) => exec(token, 'reply', { id, reply })
    for (const token of [a, c]) assert.throws(() => respond(token, 'x'))
    for (const invalid of [null, 'x'.repeat(121), 'a\nb']) assert.throws(() => respond(b, invalid))
    respond(b, '푹 쉬어💗')
    assert.equal(exec(a, 'sync', { revision: first.revision }).entries[0].reply, '푹 쉬어💗')
    assert.throws(() => exec(b, 'write', { id, entry }))
    const updated = exec(a, 'write', { id, entry: { ...entry, mood: '보통', reply: '덮어쓰기' } })
    assert.equal(updated.entries[0].reply, '푹 쉬어💗')
    assert.equal(updated.entries[0].mood, '보통')
    assert.equal(respond(b, '').entries[0].reply, null)
    exec(a, 'delete', { id })
    assert.throws(() => respond(b, 'x'))
  } finally {
    s.close()
  }
})
