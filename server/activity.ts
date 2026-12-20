import { DatabaseSync } from 'node:sqlite'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { ServerResponse } from 'node:http'

const dayOf = (ms: number) => Math.floor((ms + 9 * 3600000) / 86400000)
const file = (root: string) => join(root, 'activity.sqlite')
type Feature = 'signup' | 'visit' | 'diary' | 'photo' | 'garden' | 'cook' | 'fish' | 'question'
export function featureOf(input: {
  action: string
  entry?: { kind?: string }
  houseChange?: { type?: string }
}): Feature {
  const { action } = input
  if (action === 'write' || action === 'writePrivateEntry' || action === 'copyEntry') {
    if (input.entry?.kind === '일기') return 'diary'
    if (input.entry?.kind === '사진') return 'photo'
  }
  if (action === 'house' && input.houseChange?.type === 'cast') return 'fish'
  if (action === 'campCookFinish') return 'cook'
  if (['plant', 'water', 'harvest', 'gardenLife'].includes(action)) return 'garden'
  if (action === 'answerDay') return 'question'
  return 'visit'
}
const tags = new WeakMap<ServerResponse, { user: string; feature: Feature }>()
export function mark(res: ServerResponse, user: string | undefined, feature: Feature = 'visit') {
  if (user) tags.set(res, { user, feature })
}

// Aggregate successful activity once per account, day and feature. No payloads or raw IDs.
export function activityStore(root: string) {
  const db = new DatabaseSync(file(root))
  db.exec(`PRAGMA journal_mode=WAL;
    PRAGMA synchronous=NORMAL;
    CREATE TABLE IF NOT EXISTS hits(day INTEGER PRIMARY KEY,requests INTEGER NOT NULL,errors INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS active(day INTEGER,code TEXT,feature TEXT,PRIMARY KEY(day,code,feature)) WITHOUT ROWID;`)
  const hit = db.prepare(
    'INSERT INTO hits VALUES(?,1,?) ON CONFLICT(day) DO UPDATE SET requests=requests+1,errors=errors+excluded.errors',
  )
  const visit = db.prepare('INSERT OR IGNORE INTO active VALUES(?,?,?)')
  let last = -1
  function add(status: number, user?: string, feature?: Feature, now = Date.now()) {
    const day = dayOf(now)
    if (last !== day) {
      for (const table of ['hits', 'active'])
        db.prepare('DELETE FROM ' + table + ' WHERE day<?').run(day - 89)
      last = day
    }
    hit.run(day, Number(status >= 400))
    if (user && feature && status >= 200 && status < 300)
      visit.run(day, createHash('sha256').update(user).digest('hex'), feature)
  }
  return { add, close: () => db.close() }
}
export function collect(root: string) {
  let store: ReturnType<typeof activityStore> | undefined
  let retry = 0
  function listen(url: string | undefined, res: ServerResponse) {
    if (!url?.startsWith('/api/')) return
    res.once('finish', () => {
      if (Date.now() < retry) return
      try {
        store ??= activityStore(root)
        const tag = tags.get(res)
        store.add(res.statusCode, tag?.user, tag?.feature)
      } catch {
        retry = Date.now() + 60000
        console.warn('활동 집계 일시 중단')
      }
    })
  }
  return { listen, close: () => store?.close() }
}

export function usage(root: string, now = Date.now()) {
  if (!existsSync(file(root))) return null
  const today = dayOf(now)
  const db = new DatabaseSync(file(root), { readOnly: true })
  try {
    db.exec('BEGIN')
    const totals = db
      .prepare(
        `SELECT min(day) AS start,
      sum(CASE WHEN day>=? THEN requests ELSE 0 END) AS requests,
      sum(CASE WHEN day>=? THEN errors ELSE 0 END) AS errors FROM hits WHERE day<=?`,
      )
      .get(today - 6, today - 6, today) as Record<string, number>
    if (totals.start == null) return null
    const counts = db
      .prepare(
        `SELECT count(DISTINCT code) AS monthly,
      count(DISTINCT code) FILTER(WHERE day>=?) AS weekly,
      count(DISTINCT code) FILTER(WHERE day=?) AS daily FROM active WHERE day BETWEEN ? AND ?`,
      )
      .get(today - 6, today, today - 29, today) as Record<string, number>
    const features: Record<string, number> = {}
    for (const row of db
      .prepare(
        'SELECT feature,count(DISTINCT code) AS n FROM active WHERE day BETWEEN ? AND ? GROUP BY feature',
      )
      .all(today - 6, today))
      features[String(row.feature)] = Number(row.n)
    const retention = [1, 7, 30].map((days) => {
      const row = db
        .prepare(
          `SELECT count(*) AS eligible,coalesce(sum(EXISTS(
        SELECT 1 FROM active b WHERE b.day=a.day+? AND b.code=a.code)),0) AS retained
        FROM active a WHERE a.feature='signup' AND a.day BETWEEN ? AND ?`,
        )
        .get(days, today - 89, today - days - 1) as Record<string, number>
      return { days, eligible: row.eligible, retained: row.retained }
    })
    return {
      start: new Date(totals.start * 86400000).toISOString().slice(0, 10),
      requests: totals.requests,
      errors: totals.errors,
      daily: counts.daily,
      weekly: counts.weekly,
      monthly: counts.monthly,
      features,
      retention,
    }
  } finally {
    db.close()
  }
}
