import test from 'node:test'
import assert from 'node:assert/strict'
import { developmentConfig } from '../server/development.ts'

const local = { database: 'diary_test', host: '127.0.0.1', port: 55438, user: 'diary_app', password: 'fixture' }

test('development always targets diary_dev and ignores extra connection options', () => {
  const config = developmentConfig({ ...local, options: '-c search_path=custom' }, 'diary_app')
  assert.equal(config.database, 'diary_dev')
  assert.equal(config.options, undefined)
})

test('development refuses live, remote, owner and connection string overrides', () => {
  for (const change of [{ database: 'diary' }, { host: 'example.org' }, { user: 'diary_admin' },
    { connectionString: 'postgres://example.org/diary' }, { password: '' }])
    assert.throws(() => developmentConfig({ ...local, ...change }, 'diary_app'))
})
