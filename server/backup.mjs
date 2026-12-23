import { DatabaseSync, backup } from 'node:sqlite'
import { mkdirSync, mkdtempSync, readFileSync, lstatSync } from 'node:fs'
import { basename, resolve } from 'node:path'
import { existsSync, renameSync, rmSync, copyFileSync } from 'node:fs'
import pg from 'pg'
import { execFileSync } from 'node:child_process'

const root = resolve(process.env.DATA_DIR || '.diary')
function copyContent(dir) {
  const file = resolve(root, 'content.json')
  if (existsSync(file)) {
    if (!lstatSync(file).isFile()) throw Error('콘텐츠 파일 상태를 확인하세요.')
    copyFileSync(file, resolve(dir, 'content.json'))
  }
}
const configFile = process.env.DIARY_PG_CONFIG || resolve(root, 'postgres.json')
async function postgresBackup(dir) {
  const { host, port, database, user, password } = JSON.parse(readFileSync(configFile, 'utf8'))
  if (!host || !database || !user) throw Error('Missing PostgreSQL backup settings')
  const db = new pg.Client({ host, port, database, user, password, connectionTimeoutMillis: 5000 })
  try {
    await db.connect()
    await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
    const snapshot = (await db.query('SELECT pg_export_snapshot() AS snapshot')).rows[0].snapshot
    const images = await db.query("SELECT DISTINCT image FROM public.entries WHERE image LIKE 'file:%'")
    const uploads = resolve(root, 'uploads')
    const target = resolve(dir, 'uploads')
    mkdirSync(target)
    if (images.rowCount && !lstatSync(uploads, { throwIfNoEntry: false })?.isDirectory())
      throw Error('사진 폴더가 없거나 올바르지 않습니다.')
    for (const { image } of images.rows) {
      if (!/^file:[a-zA-Z0-9_-]+\.webp$/.test(image)) throw Error('잘못된 사진 경로')
      const source = resolve(uploads, image.slice(5))
      const dest = resolve(target, image.slice(5))
      const info = lstatSync(source, { throwIfNoEntry: false })
      if (!info?.isFile() || !info.size) throw Error('누락되거나 비어 있는 사진이 있습니다.')
      copyFileSync(source, dest)
      const bytes = readFileSync(dest)
      if (bytes.length !== info.size || !bytes.equals(readFileSync(source)))
        throw Error('사진 복사 검증 실패')
    }
    const file = resolve(dir, 'pair.dump')
    const bin =
      process.env.PG_BIN || (process.platform === 'win32' ? 'C:/Program Files/PostgreSQL/18/bin' : '')
    execFileSync(
      bin ? resolve(bin, 'pg_dump') : 'pg_dump',
      [
        '--no-password',
        '--format=custom',
        '--snapshot=' + snapshot,
        '--exclude-table-data=public.sessions',
        '--file',
        file,
      ],
      {
        windowsHide: true,
        env: {
          ...process.env,
          PGHOST: host,
          PGPORT: String(port || 5432),
          PGDATABASE: database,
          PGUSER: user,
          PGPASSWORD: password,
        },
      },
    )
    if (!lstatSync(file).size) throw Error('빈 PostgreSQL 백업입니다.')
    await db.query('COMMIT')
  } finally {
    await db.end()
  }
}

async function sqliteBackup(dir) {
  const source = new DatabaseSync(resolve(root, 'pair.sqlite'), { readOnly: true })
  const path = resolve(dir, 'pair.sqlite')
  try {
    await backup(source, path)
  } finally {
    source.close()
  }
  const copy = new DatabaseSync(path)
  try {
    if (copy.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='sessions'").get()) {
      copy.exec('PRAGMA secure_delete=ON; DELETE FROM sessions; VACUUM')
    }
    // Keep the documented single-file restore, including file-backed WebP entries.
    if (copy.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='entries'").get()) {
      const images = copy.prepare("SELECT DISTINCT image FROM entries WHERE image GLOB 'file:*'").all()
      const embed = copy.prepare('UPDATE entries SET image=? WHERE image=?')
      copy.exec('BEGIN')
      for (const { image } of images) {
        if (!/^file:[a-zA-Z0-9_-]+\.webp$/.test(image)) throw Error('잘못된 사진 경로')
        const photo = resolve(root, 'uploads', image.slice(5))
        if (!lstatSync(photo).isFile() || !lstatSync(photo).size) throw Error('사진 파일을 확인해 주세요.')
        embed.run('data:image/webp;base64,' + readFileSync(photo).toString('base64'), image)
      }
      copy.exec('COMMIT')
    }
    if (copy.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') throw Error('백업 검증 실패')
  } finally {
    copy.close()
  }
}

const postgres = process.env.DIARY_PG_CONFIG || existsSync(configFile) || existsSync(resolve(root, 'pg18'))
const backups = resolve(root, 'backups')
mkdirSync(backups, { recursive: true, mode: 0o700 })
const dir = mkdtempSync(resolve(backups, '.pending-'))
const complete = resolve(
  backups,
  (postgres ? 'postgres-' : 'snapshot-') + basename(dir).slice('.pending-'.length),
)
try {
  if (postgres) await postgresBackup(dir)
  else await sqliteBackup(dir)
  copyContent(dir)
  renameSync(dir, complete)
  console.log(resolve(complete, postgres ? 'pair.dump' : 'pair.sqlite'))
} catch (error) {
  rmSync(dir, { recursive: true, force: true })
  throw error
}
