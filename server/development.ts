import { readFileSync } from 'node:fs'
import pg from 'pg'

const database = 'diary_dev'

export function developmentConfig(source: pg.ClientConfig, user: 'diary_admin' | 'diary_app') {
  const { host, port, password } = source
  if (host !== '127.0.0.1' || !Number.isInteger(port) || source.database !== 'diary_test' ||
      source.user !== user || typeof password !== 'string' || !password || source.connectionString)
    throw Error('로컬 diary_test 연결 설정을 확인하세요.')
  return { host, port, user, password, database, connectionTimeoutMillis: 5000 }
}

export async function prepareDevelopment() {
  if (process.env.PUBLIC_ORIGIN || process.env.DIARY_PG_CONFIG || process.env.DIARY_TEST === '1')
    throw Error('개발 서버는 외부 주소, DB 경로 또는 테스트 모드 설정과 함께 실행할 수 없습니다.')
  const read = (name: string) => JSON.parse(readFileSync('.diary/' + name + '.json', 'utf8'))
  const app = developmentConfig(read('diary_test'), 'diary_app')
  const owner = developmentConfig(read('diary_test-owner'), 'diary_admin')
  if (app.port !== owner.port) throw Error('개발 DB 포트가 일치하지 않습니다.')
  const control = new pg.Client({ ...owner, database: 'diary_test' })
  await control.connect()
  try {
    const existing = await control.query(
      "SELECT shobj_description(oid, 'pg_database') AS marker FROM pg_database WHERE datname=$1", [database])
    if (existing.rowCount) {
      if (existing.rows[0].marker !== 'our-little-trip isolated development')
        throw Error('출처를 확인할 수 없는 diary_dev가 이미 있습니다. 초기화를 중단합니다.')
      return app
    }
    await control.query('CREATE DATABASE diary_dev')
    await control.query('REVOKE ALL ON DATABASE diary_dev FROM PUBLIC')
    const init = new pg.Client(owner)
    await init.connect()
    try {
      await init.query('BEGIN')
      await init.query(readFileSync('server/database/postgres.sql', 'utf8'))
      await init.query('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO diary_app')
      await init.query('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO diary_app')
      await init.query('GRANT CONNECT ON DATABASE diary_dev TO diary_app')
      await init.query("COMMENT ON DATABASE diary_dev IS 'our-little-trip isolated development'")
      await init.query('COMMIT')
    } finally {
      await init.end()
    }
    return app
  } finally {
    await control.end()
  }
}
