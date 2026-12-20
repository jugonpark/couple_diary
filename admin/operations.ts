import pg from 'pg'
import { catalog } from '../src/shop/wardrobe.ts'
import { fields, type Settings } from '../src/content.ts'

export async function analytics(db: pg.Client) {
  const day = "(now() AT TIME ZONE 'Asia/Seoul')::date"
  const week = (
    await db.query(`
    WITH cutoff AS (SELECT extract(epoch FROM ((${day}-6)::timestamp AT TIME ZONE 'Asia/Seoul'))*1000 AS start_ms)
    SELECT (SELECT count(*)::int FROM accounts WHERE created_at>=start_ms) AS joined,
           (SELECT count(*)::int FROM accounts WHERE last_login_at>=start_ms) AS logins,
           (SELECT count(*)::int FROM parcels WHERE sent>=start_ms) AS gifts FROM cutoff`)
  ).rows[0]
  const activity = (
    await db.query(`
 WITH dates AS (SELECT ${day}-n AS d FROM generate_series(0,6) n),
 answers AS (SELECT day,room,count(*) AS n FROM daily_answers
 WHERE day >= (${day}-6)::text GROUP BY day,room)
 SELECT d::text AS day,coalesce(sum(n),0)::int AS answers,
 count(*) FILTER(WHERE n=2)::int AS pairs
 FROM dates LEFT JOIN answers ON day=d::text GROUP BY d ORDER BY d`)
  ).rows
  const retention = (
    await db.query(`
 WITH together AS (SELECT room,day::date AS d FROM daily_answers GROUP BY room,day HAVING count(*)=2),
 cohort AS (SELECT room,min(d) AS first FROM together GROUP BY room)
 SELECT count(*)::int AS eligible,count(t.room)::int AS retained
 FROM cohort c LEFT JOIN together t ON t.room=c.room AND t.d=c.first+7
 WHERE c.first+7 < ${day}`)
  ).rows[0]
  const demand = (
    await db.query(
      `
 SELECT 'wear.'||id AS key, (SELECT count(*)::int FROM wardrobes WHERE (owned & flag)<>0) AS owned,
 (SELECT count(*)::int FROM parcels WHERE item=id_list.id) AS gifts
 FROM unnest($1::text[], $2::bigint[]) AS id_list(id,flag)
 UNION ALL SELECT 'home.'||item,count(*)::int,0 FROM furniture_goods GROUP BY item
 UNION ALL SELECT 'garden.'||item,count(*)::int,0 FROM garden_goods GROUP BY item
 ORDER BY owned DESC,gifts DESC,key LIMIT 10`,
      [catalog.map((c) => c.id), catalog.map((c) => c.flag)],
    )
  ).rows
  const service = (
    await db.query(`
    SELECT (SELECT count(*)::int FROM accounts a WHERE EXISTS (
      SELECT 1 FROM rooms r WHERE r.first IS NOT NULL AND r.second IS NOT NULL
      AND r.first NOT LIKE 'left:%' AND r.second NOT LIKE 'left:%' AND a.member IN(r.first,r.second)
    )) AS connected,
    count(*) FILTER(WHERE closed=0)::int AS pending,
    count(*) FILTER(WHERE closed>0)::int AS answered,
    (avg(closed-created) FILTER(WHERE closed>0 AND closed>=created)/60000)::float8 AS "meanMinutes"
    FROM support_tickets`)
  ).rows[0]
  return { service, week, activity, retention, demand: demand.filter((x) => x.owned || x.gifts) }
}
export function productName(key: string, settings: Settings) {
  const id = key + '.name'
  return settings[id] ?? fields.find((f) => f.key === id)?.value ?? key
}
export async function reply(config: pg.ClientConfig, id: string, message: string) {
  const db = new pg.Client({ ...config, connectionTimeoutMillis: 5000, statement_timeout: 5000 })
  try {
    await db.connect()
    return (
      (
        await db.query('UPDATE support_tickets SET reply=$1,closed=$2 WHERE id=$3 AND closed=0', [
          message,
          Date.now(),
          id,
        ])
      ).rowCount === 1
    )
  } finally {
    await db.end()
  }
}
