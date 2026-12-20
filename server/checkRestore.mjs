import pg from 'pg'
import { createHash } from 'node:crypto'
import { readFileSync, lstatSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

// Compare offline copies only. No record contents or credential hashes leave this process.
async function inventory(dir, config, restored) {
  const db = new pg.Client({ ...config, connectionTimeoutMillis: 5000 })
  try {
    await db.connect()
    await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
    if (restored && (await db.query('SELECT 1 FROM public.sessions LIMIT 1')).rowCount)
      throw Error('복원본에 로그인 세션이 남아 있어요.')
    const counts = {},
      hashes = new Map()
    const tables = await db.query(
      "SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename <> 'sessions' ORDER BY tablename",
    )
    for (const { tablename: name } of tables.rows) {
      const rows = await db.query(
        "SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS hash FROM public." +
          pg.escapeIdentifier(name) +
          ' t',
      )
      counts[name] = rows.rowCount
      hashes.set(
        name,
        createHash('sha256')
          .update(
            rows.rows
              .map((r) => r.hash)
              .sort()
              .join(''),
          )
          .digest('hex'),
      )
    }
    for (const name of ['accounts', 'rooms', 'entries', 'space_mail'])
      if (!hashes.has(name)) throw Error('필수 테이블이 없어요.')
    const files = await db.query(
      "SELECT DISTINCT image FROM public.entries WHERE image LIKE 'file:%' ORDER BY image",
    )
    const hash = createHash('sha256')
    const content = resolve(dir, 'content.json')
    if (existsSync(content)) {
      if (!lstatSync(content).isFile()) throw Error('콘텐츠 파일을 확인하세요.')
      hashes.set('content', createHash('sha256').update(readFileSync(content)).digest('hex'))
    }
    const folder = resolve(dir, 'uploads')
    if (files.rowCount && !lstatSync(folder).isDirectory()) throw Error('사진 폴더를 확인하세요.')
    for (const { image } of files.rows) {
      if (!/^file:[a-zA-Z0-9_-]+\.webp$/.test(image)) throw Error('사진 경로를 확인하세요.')
      const file = resolve(folder, image.slice(5))
      const stat = lstatSync(file)
      if (!stat.isFile() || !stat.size) throw Error('사진 파일을 확인하세요.')
      hash.update(image).update(createHash('sha256').update(readFileSync(file)).digest())
    }
    counts.uploads = files.rowCount
    hashes.set('uploads', hash.digest('hex'))
    return { counts, hashes }
  } finally {
    await db.end()
  }
}

export async function checkRestore(original, restored) {
  const config = (dir) => JSON.parse(readFileSync(resolve(dir, 'postgres.json'), 'utf8'))
  const a = config(original),
    b = config(restored)
  if (!a.database || !b.database || a.database === b.database)
    throw Error('이름이 서로 다른 두 DB가 필요해요.')
  const source = await inventory(original, a, false)
  const candidate = await inventory(restored, b, true)
  const differences = [...new Set([...source.hashes.keys(), ...candidate.hashes.keys()])].filter(
    (name) => source.hashes.get(name) !== candidate.hashes.get(name),
  )
  return { counts: candidate.counts, differences }
}

if (import.meta.main) {
  const [source, candidate] = process.argv.slice(2)
  if (!source || !candidate) throw Error('원본과 복원 데이터 폴더를 순서대로 지정하세요.')
  const { counts, differences } = await checkRestore(source, candidate)
  console.log({ entries: counts.entries, mail: counts.space_mail, photos: counts.uploads, differences })
  if (differences.length) {
    console.error('복원 전환 중단. 원본과 다른 테이블, 콘텐츠 또는 사진이 있습니다.')
    process.exitCode = 1
  } else console.log('대조 완료. 자동 전환은 수행하지 않습니다.')
}
