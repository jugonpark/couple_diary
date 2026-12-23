import { moods, type Trace } from '../src/spaces.ts'
import type { GameDB } from './database/postgres.ts'
import {
  keepsakes,
  type Postcard,
  publicRoom,
  partIds,
  type SpaceAction,
  type SpaceState,
  type Bottle,
} from '../src/spaces.ts'
import type { Role } from '../src/pair.ts'
import { sanitizeIslandTier } from '../src/home/yard.ts'
import { islandSlot } from './personalSpace.ts'
type Room = { id: string; first: string; second: string | null; role: Role }
type Saved = { home_data: string; yard_data?: string; visit_consent: number }
export function spaceStore(db: GameDB) {
  if (!('postgres' in db)) {
    db.exec(
      'CREATE TABLE IF NOT EXISTS space_greetings(room TEXT NOT NULL, recipient INTEGER NOT NULL, sent INTEGER NOT NULL, PRIMARY KEY(room,recipient))',
    )
    db.exec(
      'CREATE TABLE IF NOT EXISTS space_mail(id INTEGER PRIMARY KEY, room TEXT NOT NULL, recipient INTEGER NOT NULL, sent INTEGER NOT NULL, text TEXT NOT NULL, gift INTEGER NOT NULL); CREATE INDEX IF NOT EXISTS mail_recipient ON space_mail(room,recipient,id)',
    )
    db.exec(`
      CREATE TABLE IF NOT EXISTS space_mood(room TEXT, role INTEGER, mood INTEGER, PRIMARY KEY(room,role));
      CREATE TABLE IF NOT EXISTS space_news(id INTEGER PRIMARY KEY AUTOINCREMENT,room TEXT,recipient INTEGER,kind TEXT,sent INTEGER,seen INTEGER DEFAULT 0, UNIQUE(room,recipient,kind));
    `)
  }
  const mood = db.prepare('SELECT mood FROM space_mood WHERE room=? AND role=?')
  const news = db.prepare(
    'SELECT id,kind,sent,seen FROM space_news WHERE room=? AND recipient=? ORDER BY id DESC',
  )
  const push = db.prepare('INSERT INTO space_news(room,recipient,kind,sent) VALUES(?,?,?,?) ON CONFLICT(room,recipient,kind) DO UPDATE SET sent=excluded.sent,seen=0,id=excluded.id')
  function notify(row: Room, role: Role, kind: Trace['kind']) {
    if (row.second && !row.second.startsWith('left:') && !row.first.startsWith('left:'))
      push.run(row.id, 1 - role, kind, Date.now())
  }
  const inbox = db.prepare(
    'SELECT text,gift,sent FROM space_mail WHERE room=? AND recipient=? ORDER BY id DESC LIMIT 20',
  )
  const read = db.prepare('SELECT home_data,yard_data,visit_consent FROM user_spaces WHERE owner_id=?')
  const greeting = db.prepare('SELECT sent FROM space_greetings WHERE room=? AND recipient=?')
  const beach = db.prepare("SELECT pick_a,pick_b FROM shared_souvenirs WHERE pair_id=? AND spot_id='beach'")
  // Server membership, never a client-supplied owner or character, determines the target.
  function owner(row: Room, role: number) {
    const member = role === row.role ? row.first : row.second
    if (!member || member.startsWith('left:')) return null
    const account = db.prepare('SELECT id FROM accounts WHERE member=?').get(member)
    return account ? String(account.id) : 'legacy:' + row.id + ':' + role
  }
  function state(row: Room, role: Role): SpaceState {
    const me = owner(row, role),
      other = owner(row, 1 - role)
    const mine = me ? (read.get(me) as Saved | undefined) : null
    const theirs = other ? (read.get(other) as Saved | undefined) : null
    const saved = beach.get(row.id)
    const bottle: Bottle = [null, null]
    for (const slot of [0, 1] as const) {
      const i = partIds[slot].indexOf(String(saved?.[slot ? 'pick_b' : 'pick_a']))
      if (i >= 0) bottle[slot] = i
    }
    let guestRoom = null
    if (theirs?.visit_consent && me) {
      const data = JSON.parse(theirs.home_data)
      const theirTier = sanitizeIslandTier(JSON.parse(theirs.yard_data ?? '{}')[islandSlot])
      if (data?.mobileLayout && data?.pairId === row.id)
        guestRoom = publicRoom(data.mobileLayout, theirTier)
    }
    return {
      mood: Number(mood.get(row.id, role)?.mood ?? -1),
      partnerMood: other ? Number(mood.get(row.id, 1 - role)?.mood ?? -1) : -1,
      arrivals: news.all(row.id, role) as Trace[],
      published: !!mine?.visit_consent && JSON.parse(mine.home_data)?.pairId === row.id,
      guestRoom,
      mail: inbox.all(row.id, role) as Postcard[],
      greeting: Number(greeting.get(row.id, role)?.sent ?? 0),
      bottle,
    }
  }
  function act(row: Room, role: Role, a?: SpaceAction) {
    const me = owner(row, role)
    if (!me || !a || typeof a !== 'object' || 'owner' in a || 'ownerId' in a || 'role' in a)
      throw Error('공간 권한을 확인해 주세요.')
    switch (a.kind) {
      case 'mood':
        if (!owner(row, 1 - role) || !Number.isInteger(a.value) || a.value < -1 || a.value >= moods.length)
          throw Error('함께 나눌 상태를 골라 주세요.')
        db.prepare('INSERT INTO space_mood(room,role,mood) VALUES(?,?,?) ON CONFLICT(room,role) DO UPDATE SET mood=excluded.mood').run(
          row.id,
          role,
          a.value,
        )
        break
      case 'seen':
        if (!Number.isSafeInteger(a.through) || a.through < 1) throw Error('소식을 다시 확인해 주세요.')
        db.prepare('UPDATE space_news SET seen=1 WHERE room=? AND recipient=? AND id<=?').run(
          row.id,
          role,
          a.through,
        )
        break
      case 'publish': {
        const saved = read.get(me) as Saved | undefined
        const existing = JSON.parse(saved?.home_data ?? '{}')
        const serverTier = sanitizeIslandTier(JSON.parse(saved?.yard_data ?? '{}')[islandSlot])
        const home = JSON.stringify({
          ...existing,
          mobileLayout: publicRoom(a.view, serverTier),
          pairId: row.id,
        })
        db.prepare(
          'INSERT INTO user_spaces(owner_id,home_data,visit_consent,updated_at) VALUES(?,?,1,?) ON CONFLICT(owner_id) DO UPDATE SET home_data=excluded.home_data,visit_consent=1,updated_at=excluded.updated_at',
        ).run(me, home, Date.now())
        break
      }
      case 'hide':
        db.prepare('UPDATE user_spaces SET visit_consent=0,updated_at=? WHERE owner_id=?').run(Date.now(), me)
        break
      case 'mail':
        if (!state(row, role).guestRoom) throw Error('공개된 집에만 편지를 남길 수 있어요.')
        if (
          typeof a.text !== 'string' ||
          !a.text.trim() ||
          a.text.length > 160 ||
          !Number.isInteger(a.gift) ||
          a.gift < 0 ||
          a.gift >= keepsakes.length
        )
          throw Error('선물과 편지 내용을 확인해 주세요.')
        db.prepare('INSERT INTO space_mail(room,recipient,sent,text,gift) VALUES(?,?,?,?,?)').run(
          row.id,
          1 - role,
          Date.now(),
          a.text.trim(),
          a.gift,
        )
        notify(row, role, 'mail')
        break
      case 'visit':
      case 'greet':
        if (!state(row, role).guestRoom) throw Error('공개된 집만 방문할 수 있어요.')
        if (a.kind === 'greet')
          db.prepare('INSERT INTO space_greetings(room,recipient,sent) VALUES(?,?,?) ON CONFLICT(room,recipient) DO UPDATE SET sent=excluded.sent').run(
            row.id,
            1 - role,
            Date.now(),
          )
        if (a.kind === 'greet') notify(row, role, 'greet')
        break
      default:
        throw Error('방문객은 편집할 수 없어요.')
    }
  }
  return { state, act, notify }
}
