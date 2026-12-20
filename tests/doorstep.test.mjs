import { test } from 'node:test'
import assert from 'node:assert/strict'
import { waitingAtDoor } from '../src/home/doorstep.ts'
test('현관에서 상대가 보낸 새 우편만 발견하고 포장 속 내용은 공개하지 않는다', () => {
  const wrap = { paper: 'mint', ribbon: 'honey' }
  const pair = {
    role: 0,
    parcels: [
      { sender: 0, id: 'mine' },
      { sender: 1, id: 'opened', opened: 5 },
      { sender: 1, id: 'theirs', letter: '비밀', item: 'hat', ...wrap },
    ],
    spaces: { arrivals: [{ kind: 'mail', id: 3, sent: 901, seen: 0 }], mail: [{ gift: 2, text: '비밀' }] },
  }
  const first = waitingAtDoor(pair, [])
  assert.match(first.line, /조개 목걸이/)
  const second = waitingAtDoor(pair, [first.id])
  assert.deepEqual(second.wrap, wrap)
  assert.equal(second.id, 'theirs')
  assert.equal(waitingAtDoor(pair, [first.id, second.id]), undefined)
  pair.spaces.arrivals[0].seen = 1
  assert.equal(waitingAtDoor(pair, []).id, 'theirs')
  assert.equal(waitingAtDoor({ ...pair, departed: true }, []), undefined)
  assert.equal(waitingAtDoor(null, []), undefined)
})

test('새 흔적은 내용 공개와 읽음 처리 없이 가장 최근 한 건만 발견한다', () => {
  for (const kind of ['diary', 'water', 'greet', 'bottle']) {
    const trace = { kind, id: 10, sent: 99, seen: 0, text: '비공개' }
    const pair = { role: 1, parcels: [], spaces: { arrivals: [trace, { ...trace, id: 9 }] } }
    const found = waitingAtDoor(pair, [])
    assert.ok(found.line && !found.line.includes(trace.text))
    assert.equal(trace.seen, 0)
    assert.equal(waitingAtDoor(pair, [found.id]), undefined)
    assert.equal(waitingAtDoor({ ...pair, departed: true }, []), undefined)
  }
})
