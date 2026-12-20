import { usage } from '../server/activity.ts'
import { analytics, productName } from './operations.ts'
import { current } from '../server/contentStore.ts'
import pg from 'pg'
import { readFileSync } from 'node:fs'
import { lstat, readdir, statfs } from 'node:fs/promises'
import { join } from 'node:path'
import { recent } from '../server/operationLog.ts'

export type Target = 'local' | 'dev'
export type Page = 'summary' | 'people' | 'couples' | 'storage' | 'events' | 'content' | 'metrics' | 'support'
export function source(target: Target) {
  const dev = target === 'dev'
  const root = dev ? '.diary/development' : '.diary'
  const origin = dev ? 'http://127.0.0.2:5175' : 'http://127.0.0.1:5174'
  function config() {
    const settings = JSON.parse(readFileSync(dev ? '.diary/diary_test.json' : '.diary/postgres.json', 'utf8'))
    const { host, port, user, password, database } = settings
    if (
      host !== '127.0.0.1' ||
      user !== 'diary_app' ||
      !Number.isInteger(port) ||
      database !== (dev ? 'diary_test' : 'diary') ||
      !password
    )
      throw Error('설정 확인 필요')
    return { host, port, user, password, database: dev ? 'diary_dev' : 'diary' }
  }
  return { root, origin, config }
}

const inlineBytes = `(SELECT COALESCE(SUM((length(image)-23)/4*3 - CASE WHEN image LIKE '%==' THEN 2 WHEN image LIKE '%=' THEN 1 ELSE 0 END),0)::float8 FROM entries WHERE image LIKE 'data:image/webp;base64,%')`
export const pageSize = 20
export async function readDb(config: pg.ClientConfig, page: Page, offset: number) {
  const client = new pg.Client({
    ...config,
    options: '-c default_transaction_read_only=on',
    connectionTimeoutMillis: 6000,
    statement_timeout: 5000,
    query_timeout: 6500,
  })
  const start = Date.now()
  try {
    await client.connect()
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
    const {
      rows: [stats],
    } = await client.query(
      page === 'people'
        ? 'SELECT count(*)::int AS members FROM accounts'
        : page === 'couples'
          ? 'SELECT count(*) FILTER(WHERE second IS NOT NULL)::int AS couples,count(*) FILTER(WHERE second IS NULL)::int AS waiting FROM rooms'
          : page === 'support' || page === 'content' || page === 'events'
            ? 'SELECT 1'
            : `SELECT (SELECT count(*)::int FROM accounts) AS members,
        (SELECT count(*)::int FROM rooms WHERE second IS NOT NULL) AS couples,
        (SELECT count(*)::int FROM rooms WHERE second IS NULL) AS waiting,
        (SELECT count(*)::int FROM entries) AS entries,
        (SELECT count(*)::int FROM entries WHERE image IS NOT NULL) AS photos,
        ${inlineBytes} AS inline,
        pg_database_size(current_database())::float8 AS bytes`,
    )
    let rows = []
    if (page === 'people')
      rows = (
        await client.query(
          `
      SELECT substr(md5('account-' || a.id),1,12) AS code, a.created_at::float8 AS created,
        a.last_login_at::float8 AS login,
        CASE WHEN r.id IS NULL THEN '미연결' WHEN r.second IS NULL THEN '초대 대기' ELSE '연결됨' END AS state
      FROM accounts a LEFT JOIN rooms r ON a.member=r.first OR a.member=r.second
      ORDER BY a.created_at DESC,a.id LIMIT $1 OFFSET $2`,
          [pageSize, offset],
        )
      ).rows
    if (page === 'couples')
      rows = (
        await client.query(
          `
      SELECT substr(md5('room-' || id),1,12) AS code, CASE WHEN second IS NULL THEN '초대 대기' ELSE '연결됨' END AS state,
        revision::float8 AS revision FROM rooms ORDER BY id LIMIT $1 OFFSET $2`,
          [pageSize, offset],
        )
      ).rows
    const metrics = page === 'metrics' ? await analytics(client) : null
    if (page === 'support') {
      rows = (
        await client.query(
          'SELECT id,message,created::float8,reply,closed::float8,count(*) OVER()::int AS total FROM support_tickets ORDER BY (closed=0) DESC,created DESC,id LIMIT $1 OFFSET $2',
          [pageSize, offset],
        )
      ).rows
    }
    await client.query('COMMIT')
    return { stats, rows, metrics, ms: Date.now() - start }
  } finally {
    await client.end()
  }
}

async function list(dir: string) {
  return readdir(dir, { withFileTypes: true }).catch((e) => {
    if (e.code === 'ENOENT') return []
    throw e
  })
}
export async function storage(root: string, sizes = new Map<string, number>()) {
  const uploads = join(root, 'uploads')
  const budget = Number(process.env.DIARY_PHOTO_BUDGET_BYTES ?? 104857600)
  if (!Number.isSafeInteger(budget) || budget < 0) throw Error('budget')
  const files = (await list(uploads)).filter((f) => f.isFile() && /^[\w-]+\.webp$/.test(f.name))
  // Uploads have immutable UUID names. Reconcile new/deleted files on each listing.
  const live = new Set(files.map((f) => f.name))
  for (const name of sizes.keys()) if (!live.has(name)) sizes.delete(name)
  const missing = files.filter((f) => !sizes.has(f.name))
  for (let i = 0; i < missing.length; i += 32) {
    await Promise.all(
      missing.slice(i, i + 32).map(async (f) => {
        const info = await lstat(join(uploads, f.name))
        if (info.isFile()) sizes.set(f.name, info.size)
      }),
    )
  }
  let used = 0
  for (const size of sizes.values()) used += size
  const disk = await statfs(root)
  return { used, budget, free: disk.bavail * disk.bsize, files: files.length }
}

export async function backups(root: string) {
  const dir = join(root, 'backups')
  return (
    await Promise.all(
      (await list(dir))
        .filter((d) => d.isDirectory() && /^postgres-[\w-]+$/.test(d.name))
        .map(async (d) => {
          const dump = await lstat(join(dir, d.name, 'pair.dump')).catch((e) => {
            if (e.code !== 'ENOENT') throw e
            return null
          })
          const ok = !!dump?.isFile() && dump.size > 0
          return {
            at: dump?.mtimeMs ?? (await lstat(join(dir, d.name))).mtimeMs,
            bytes: ok && dump ? dump.size : 0,
            ok,
          }
        }),
    )
  )
    .sort((a, b) => b.at - a.at)
    .slice(0, 10)
}

async function appStatus(origin: string) {
  const start = Date.now()
  const response = await fetch(origin + '/api/account', {
    method: 'POST',
    headers: { origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'me' }),
    signal: AbortSignal.timeout(4000),
    redirect: 'error',
  })
  if (!response.ok || (await response.json()).user !== null) throw Error('app')
  return Date.now() - start
}

export async function snapshot(
  data: ReturnType<typeof source>,
  page: Page,
  offset: number,
  files = fileCache(),
) {
  const { root, origin } = data
  const [[db, app], [photos, history]] = await Promise.all([
    Promise.allSettled([
      Promise.resolve().then(() => readDb(data.config(), page, offset)),
      appStatus(origin),
    ] as const),
    files(root),
  ])
  if (db.status === 'fulfilled' && db.value.metrics) {
    const settings = current(root).values
    for (const item of db.value.metrics.demand) item.name = productName(item.key, settings)
  }
  let activity = null,
    activityError = false
  if (page === 'metrics') {
    try {
      activity = usage(root)
    } catch {
      activityError = true
    }
  }
  return {
    activity,
    activityError,
    at: Date.now(),
    app: app.status === 'fulfilled' ? app.value : null,
    db: db.status === 'fulfilled' ? db.value : null,
    photos: photos.status === 'fulfilled' ? photos.value : null,
    backups: history.status === 'fulfilled' ? history.value : null,
    errors: page === 'events' ? recent(join(root, 'operations')) : [],
  }
}

export function fileCache(clock = Date.now) {
  const totals = new Map<string, { sizes: Map<string, number>; until: number }>()
  function scan(root: string) {
    let photos = totals.get(root)
    if (!photos || photos.until <= clock()) {
      photos = { sizes: new Map(), until: clock() + 600000 }
      totals.set(root, photos)
    }
    return Promise.allSettled([storage(root, photos.sizes), backups(root)] as const)
  }
  const cache = new Map<string, { until: number; value: ReturnType<typeof scan> }>()
  return (root: string) => {
    const old = cache.get(root)
    if (old && old.until > clock()) return old.value
    const entry = { until: Infinity, value: scan(root) }
    cache.set(root, entry)
    void entry.value.then(() => {
      entry.until = clock() + 30000
    })
    return entry.value
  }
}

export async function health(data: ReturnType<typeof source>, files: ReturnType<typeof fileCache>) {
  async function probe() {
    const db = new pg.Client({
      ...data.config(),
      connectionTimeoutMillis: 5000,
      statement_timeout: 5000,
      query_timeout: 6500,
    })
    try {
      await db.connect()
      return (await db.query(`SELECT ${inlineBytes} AS inline`)).rows[0].inline as number
    } finally {
      await db.end()
    }
  }
  const [[db, app], [photos, history]] = await Promise.all([
    Promise.allSettled([probe(), appStatus(data.origin)] as const),
    files(data.root),
  ])
  const warnings: string[] = []
  if (db.status === 'rejected') warnings.push('DB 연결 실패')
  if (app.status === 'rejected') warnings.push('앱 응답 실패')
  if (photos.status === 'rejected') warnings.push('사진 저장소 조회 실패')
  else if (
    photos.value.budget &&
    photos.value.used + (db.status === 'fulfilled' ? db.value : 0) >= photos.value.budget * 0.9
  )
    warnings.push('사진 용량 90% 이상')
  if (history.status === 'rejected' || history.value[0]?.ok === false) warnings.push('백업 점검 필요')
  else if (!history.value.length) warnings.push('전체 백업 없음')
  return warnings
}
