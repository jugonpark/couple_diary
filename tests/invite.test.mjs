import { test } from 'node:test'
import assert from 'node:assert/strict'
import { inviteCode, inviteMessage } from '../src/journal/invite.ts'

test('invite accepts the copied message, lowercase and grouped codes', () => {
  const code = '0123456789ABCDEF01'
  assert.equal(inviteCode(inviteMessage(code)), code)
  assert.equal(inviteCode(' 012345-6789ab cdef01 '), code)
  for (const raw of [
    '',
    'short',
    code + '0',
    'F'.repeat(17) + 'Z',
    'https://example.com/' + code,
    code + ' ' + code,
  ])
    assert.equal(inviteCode(raw), '')
})
