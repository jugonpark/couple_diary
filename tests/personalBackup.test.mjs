import test from 'node:test'
import assert from 'node:assert/strict'
import { initial, key } from '../src/game.ts'
import { snapshot, parseBackup, preview, applyBackup, recoverBackup } from '../src/personalBackup.ts'
const notes = 'our-trip-notes'
const entry = { id: 'a', kind: '일기', text: '한글 🌷', time: '', day: '2026.12.18', author: 0 }
const image = 'data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA'
const photo = {
  id: 5,
  day: entry.day,
  reason: '여행지 도착',
  stage: 1,
  tasks: ['산책'],
  seconds: 0,
  sessions: 1,
  image,
}
function storage(entries = [], photos = []) {
  const map = new Map([
    [notes, JSON.stringify({ entries, basket: { flowers: 7 } })],
    [key, JSON.stringify({ ...initial(Date.now()), photos, stars: 99 })],
    ['secret', 'private'],
  ])
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
  }
}
const source = storage([entry, { ...entry, id: 'b', kind: '약속', time: '13:00' }], [photo])
test('personal export is scoped and repeated imports preserve the game and garden', () => {
  const raw = JSON.stringify(snapshot(source))
  assert.doesNotMatch(raw, /secret|stars|basket|wardrobe/)
  const data = parseBackup(raw),
    target = storage()
  applyBackup(target, data, snapshot(target), false)
  assert.deepEqual(snapshot(target), data)
  assert.equal(JSON.parse(target.getItem(key)).stars, 99)
  assert.equal(JSON.parse(target.getItem(notes)).basket.flowers, 7)
  assert.equal(preview(snapshot(target), data).duplicates, 3)
})
test('conflicts need consent and reimport does not multiply copies', () => {
  const data = snapshot(source),
    target = storage([{ ...entry, text: '원본' }], [{ ...photo, stage: 2 }])
  assert.equal(preview(snapshot(target), data).conflicts, 2)
  applyBackup(target, data, snapshot(target), false)
  assert.equal(snapshot(target).entries.length, 2)
  applyBackup(target, data, snapshot(target), true)
  assert.equal(snapshot(target).entries.find((e) => e.id === 'a').text, '원본')
  assert.equal(snapshot(target).photos.length, 2)
  assert.equal(preview(snapshot(target), data).duplicates, 3)
})
test('reject damaged or unsupported files before writing', () => {
  for (const patch of [
    { version: 2 },
    { entries: [entry, entry] },
    { entries: [{ ...entry, id: '' }] },
    { entries: [{ ...entry, day: '2026.02.30' }] },
    { entries: [{ ...entry, text: 123 }] },
    { photos: [{ ...photo, image: 'data:image/webp;base64,UklGRg==' }] },
    { photos: [{ ...photo, image: image + 'a'.repeat(2000000) }] },
  ])
    assert.throws(() => parseBackup(JSON.stringify({ ...snapshot(source), ...patch })))
})
test('quota, stale previews and interruption keep the prior two stores', () => {
  for (const failure of [1, 2, 3]) {
    const target = storage(),
      original = new Map(target.map),
      write = target.setItem
    let i = 0,
      interrupted
    target.setItem = (k, v) => {
      if (++i === failure) {
        interrupted = new Map(target.map)
        throw Error('quota')
      }
      write(k, v)
    }
    assert.throws(() => applyBackup(target, snapshot(source), snapshot(target), false))
    assert.deepEqual(target.map, original)
    if (failure === 3) {
      target.map.clear()
      for (const [k, v] of interrupted) write(k, v)
      recoverBackup(target)
      assert.deepEqual(target.map, original)
    }
  }
  const target = storage(),
    before = snapshot(target)
  target.setItem(notes, JSON.stringify([entry]))
  assert.throws(() => applyBackup(target, snapshot(source), before, false))
})
