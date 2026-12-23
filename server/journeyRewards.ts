import type { GameDB } from './database/postgres.ts'
import {
  passportPrizes,
  calendar,
  prizes,
  weeklyGoal,
  unlocked,
  type JourneyRewards,
} from '../src/seasonPass.ts'
import type { Role, RequestData } from '../src/pair.ts'

export function journeyRewards(db: GameDB) {
  if (!('postgres' in db)) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS passports(room TEXT PRIMARY KEY, stamps INTEGER DEFAULT 0);
      CREATE TABLE IF NOT EXISTS journey_claims(
        room TEXT,member INTEGER,kind TEXT,period TEXT, PRIMARY KEY(room,member,kind,period)
      );
      CREATE TABLE IF NOT EXISTS journey_unlocks(
        room TEXT PRIMARY KEY,ribbons INTEGER DEFAULT 0,lights INTEGER DEFAULT 0
      );
    `)
  }
  const book = db.prepare('SELECT stamps FROM passports WHERE room=?')
  const mark = db.prepare(
    'INSERT INTO passports VALUES(?,?) ON CONFLICT(room) DO UPDATE SET stamps=passports.stamps | excluded.stamps',
  )
  function stamp(room: string, stop: number) {
    if (!Number.isInteger(stop) || stop < 0 || stop > 3) return
    const bit = 1 << stop
    if (!(Number(book.get(room)?.stamps) & bit)) mark.run(room, bit)
  }
  const weekly = db.prepare('SELECT COUNT(*) AS n FROM bond_rewards WHERE room=? AND day BETWEEN ? AND ?')
  const completed = db.prepare('SELECT 1 FROM bond_rewards WHERE room=? AND day=? AND moment=?')
  const claims = db.prepare(
    "SELECT kind FROM journey_claims WHERE room=? AND member=? AND ((kind='week' AND period=?) OR (kind!='week' AND period=?) OR period='passport')",
  )
  const unlocks = db.prepare('SELECT ribbons,lights FROM journey_unlocks WHERE room=?')
  const claim = db.prepare('INSERT INTO journey_claims VALUES(?,?,?,?) ON CONFLICT DO NOTHING')
  const credit = db.prepare('UPDATE wardrobes SET earned=earned+? WHERE room=? AND member=?')
  function state(room: string, role: Role, day: string): JourneyRewards {
    const { start, quest } = calendar(day)
    const rows = claims.all(room, role, start, day).map((r) => r.kind)
    const data = unlocks.get(room)
    const mask = Number(data?.ribbons ?? 0)
    return {
      day,
      start,
      stamps: Number(book.get(room)?.stamps ?? 0),
      redeemed: (rows.includes('stamp0') ? 1 : 0) | (rows.includes('stamp1') ? 2 : 0),
      count: Number(weekly.get(room, start, day)?.n),
      done: !!completed.get(room, day, quest.key),
      claimed: {
        attendance: rows.includes('attendance'),
        quest: rows.includes('quest'),
        week: rows.includes('week'),
      },
      ribbons: [!!(mask & 1), !!(mask & 2)],
      lights: Number(data?.lights ?? 0),
    }
  }
  function act(
    room: string,
    role: Role,
    day: string,
    total: number,
    input: RequestData,
    onComplete: () => void,
    amounts = prizes,
    award?: (amount:number)=>void,
  ) {
    function grant(amount:number) {
      if(award) award(amount)
      else if(!credit.run(amount,room,role).changes) throw Error('별 조각 동기화 후 다시 시도해 주세요.')
    }
    db.exec('BEGIN IMMEDIATE')
    try {
      const pass = state(room, role, day)
      const { prize, ribbon, light } = input
      if (input.action === 'redeemPassport') {
        const i = input.milestone
        if ((i !== 0 && i !== 1) || pass.stamps.toString(2).split('1').length - 1 < (i + 1) * 2)
          throw Error('도장을 더 모아 주세요.')
        if (claim.run(room, role, 'stamp' + i, 'passport').changes) grant(passportPrizes[i])
      } else if (input.action === 'claimPrize') {
        if (input.answerDay !== day || !prize || typeof prize !== 'string' || !Object.hasOwn(prizes, prize))
          throw Error('오늘의 보상을 다시 확인해 주세요.')
        if ((prize === 'quest' && !pass.done) || (prize === 'week' && pass.count < weeklyGoal))
          throw Error('먼저 둘이 목표를 마쳐 주세요.')
        if (claim.run(room, role, prize, prize === 'week' ? pass.start : day).changes) {
          grant(amounts[prize])
        }
      } else if (input.action === 'wearRibbon') {
        if (!unlocked(total, 3) || typeof ribbon !== 'boolean') throw Error('친밀도 3부터 입을 수 있어요.')
        const bit = 1 << role
        db.prepare(
          'INSERT INTO journey_unlocks(room,ribbons) VALUES(?,?) ON CONFLICT(room) DO UPDATE SET ribbons=(journey_unlocks.ribbons & ?) | excluded.ribbons',
        ).run(room, ribbon ? bit : 0, ~bit)
      } else {
        if (
          !unlocked(total, 4) ||
          typeof light !== 'number' ||
          !Number.isInteger(light) ||
          light < 0 ||
          light >= 6 ||
          light % 2 !== role
        )
          throw Error('내 별을 골라 주세요.')
        const next = pass.lights | (1 << light)
        db.prepare(
          'INSERT INTO journey_unlocks(room,lights) VALUES(?,?) ON CONFLICT(room) DO UPDATE SET lights=excluded.lights',
        ).run(room, next)
        if (next === 63 && pass.lights !== 63) onComplete()
      }
      db.exec('COMMIT')
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
  }
  return { state, act, stamp }
}
