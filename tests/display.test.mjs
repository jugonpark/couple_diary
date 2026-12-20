import { image as testWebp } from './betaFixtures.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { collection, displayFor, setDisplay, recollections } from '../src/home/display.ts'
import { publicRoom } from '../src/spaces.ts'
import { newHome } from '../src/home/home.ts'
import { createPairService } from '../server/pair.ts'

test('기존 소장품을 유지하고 교환, 보관, 새 수집과 재배치를 처리한다', () => {
  const owned = collection({ '0-0': 1, '2-2': 3 }, true)
  const initial = displayFor(undefined, owned)
  const move = (old, item, slot) =>
    setDisplay(
      old,
      { type: 'display', revision: old.revision, item, slot, section: 'shelf' },
      owned,
      () => false,
    )
  const next = move(initial, 'bottle', 0)
  assert.equal(next.shelf[9], '0-0')
  assert.equal(next.shelf[0], 'bottle')
  const packed = move(next, null, 0)
  assert.equal(displayFor(packed, [...owned, '1-0']).shelf[0], null)
  assert.deepEqual(packed.stored, ['bottle'])
  assert.equal(move(packed, 'bottle', 3).shelf[3], 'bottle')
  assert.throws(() => move(next, '0-2', 1))
  assert.throws(() => move(next, 'bottle', 10))
  assert.equal(publicRoom({ ...newHome(), display: next }).display, undefined)
  assert.match(recollections([], next.shelf, '바다유리 등대병')[0].line, /바다유리 등대병/)
})
test('공동 액자는 같은 방의 공개 사진만 허용하며 동시 변경과 삭제를 처리한다', () => {
  const service = createPairService(':memory:')
  try {
    const run = (token, action = 'sync', params = {}) => service.execute({ token, action, ...params })
    const a = run(null, 'create', { role: 0 }).token
    const b = run(null, 'join', { code: run(a).invite }).token
    const c = run(null, 'create', { role: 0 }).token
    const entry = {
      day: '2026.03.14',
      time: '',
      text: '한강에서 함께',
      kind: '사진',
      image: testWebp,
    }
    const photo = run(a, 'write', { entry }).entries[0]
    const foreign = run(c, 'write', { entry }).entries[0]
    const set = (item, revision = 0) =>
      run(b, 'house', { houseChange: { type: 'display', section: 'frames', slot: 1, item, revision } })
    assert.throws(() => set(foreign.id))
    assert.throws(() => set('https://example.com/foo'))
    assert.equal(set(photo.id).house.display.frames[1], photo.id)
    assert.throws(() => set(null))
    assert.equal(run(a).house.display.frames[1], photo.id)
    run(a, 'delete', { id: photo.id })
    assert.equal(run(b).house.display.frames[1], null)
  } finally {
    service.close()
  }
})
