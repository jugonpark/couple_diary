import test from 'node:test'
import assert from 'node:assert/strict'
import { partnerBriefing } from '../src/partnerBriefing.ts'

function basePair(overrides = {}) {
  return {
    role: 0,
    invite: '',
    profiles: [
      { species: 'bear', nickname: '곰돌이', personality: '다정한' },
      { species: 'raccoon', nickname: '라쿠니', personality: '발랄한' },
    ],
    daily: { today: { day: '2026-12-18', partnerReady: false, memory: null } },
    parcels: [],
    beds: [null, null, null, null, null, null],
    house: { cooking: null },
    ...overrides,
  }
}

test('partnerBriefing returns empty when unpaired or invite pending', () => {
  assert.deepEqual(partnerBriefing(null), [])
  assert.deepEqual(partnerBriefing(basePair({ invite: 'ABC123' })), [])
})

test('partnerBriefing summarizes async question, parcels, garden water, and cooking', () => {
  const pair = basePair({
    daily: { today: { day: '2026-12-18', partnerReady: true, memory: null } },
    parcels: [
      { id: 1, sender: 1, opened: false },
      { id: 2, sender: 1, opened: true },
      { id: 3, sender: 0, opened: false },
    ],
    beds: [{ planter: 1, bloomAt: null }, { planter: 0, bloomAt: null }, null, null, null, null],
    house: { cooking: { chef: 1, joined: false, recipe: 'ramen' } },
  })
  const items = partnerBriefing(pair)
  assert.equal(items.length, 4)
  assert.deepEqual(
    items.map((i) => i.target),
    ['day', 'inbox', 'garden', 'house'],
  )
  assert.match(items[0].text, /라쿠니/)
  assert.match(items[1].text, /1개/)
  assert.match(items[2].text, /1송이/)
  assert.match(items[3].text, /둘만의 집/)
})
