import type { DatabaseSync } from 'node:sqlite'

export function initializePairSchema(db: DatabaseSync) {
  db.exec(`
  CREATE TABLE IF NOT EXISTS star_wallets(scope TEXT NOT NULL, owner TEXT NOT NULL, balance BIGINT NOT NULL CHECK(balance>=0), data TEXT NOT NULL, revision BIGINT NOT NULL DEFAULT 0, PRIMARY KEY(scope,owner));
  CREATE TABLE IF NOT EXISTS star_entries(scope TEXT NOT NULL, owner TEXT NOT NULL, receipt TEXT NOT NULL, reason TEXT NOT NULL, amount BIGINT NOT NULL, created BIGINT NOT NULL, PRIMARY KEY(scope,owner,receipt));
  CREATE TABLE IF NOT EXISTS rooms(
    id TEXT PRIMARY KEY, first TEXT UNIQUE, second TEXT UNIQUE, invite TEXT UNIQUE,
    role INTEGER NOT NULL,stage INTEGER NOT NULL,revision INTEGER DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS last_positions(room TEXT PRIMARY KEY, stage INTEGER NOT NULL, path TEXT NOT NULL,garden TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS entries(
    id TEXT PRIMARY KEY,room TEXT,day TEXT,kind TEXT,time TEXT,author INTEGER,text TEXT,image TEXT
  );
  CREATE INDEX IF NOT EXISTS entries_room ON entries(room,day);
  CREATE TABLE IF NOT EXISTS gardens(
    room TEXT PRIMARY KEY, id TEXT NOT NULL, flowerId TEXT NOT NULL, planter INTEGER NOT NULL, bloomAt INTEGER
  );
  CREATE TABLE IF NOT EXISTS baskets(
    room TEXT NOT NULL, member INTEGER NOT NULL, flowers INTEGER NOT NULL DEFAULT 0,
    bouquets INTEGER NOT NULL DEFAULT 0, received INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(room,member)
  );
  CREATE TABLE IF NOT EXISTS bond_rewards(
    room TEXT NOT NULL, day TEXT NOT NULL, moment TEXT NOT NULL, PRIMARY KEY(room,day,moment)
  );
  CREATE TABLE IF NOT EXISTS daily_answers(
    room TEXT NOT NULL,day TEXT NOT NULL,role INTEGER NOT NULL,prompt TEXT NOT NULL,
    answer TEXT NOT NULL,memory TEXT,PRIMARY KEY(room,day,role)
  );
  CREATE TABLE IF NOT EXISTS parcels(
    id TEXT PRIMARY KEY, room TEXT NOT NULL, sender INTEGER NOT NULL, item TEXT NOT NULL,
    price INTEGER NOT NULL, paper TEXT NOT NULL, ribbon TEXT NOT NULL, letter TEXT NOT NULL,
    sent INTEGER NOT NULL, opened INTEGER, UNIQUE(room,sender,item)
  );
  CREATE TABLE IF NOT EXISTS purchase_offsets(room TEXT NOT NULL, member BIGINT NOT NULL, delta BIGINT NOT NULL, PRIMARY KEY(room,member));
  CREATE TABLE IF NOT EXISTS wardrobes(
    room TEXT NOT NULL, member INTEGER NOT NULL, earned INTEGER NOT NULL,
    owned INTEGER NOT NULL, wearing INTEGER NOT NULL, PRIMARY KEY(room,member)
  );
  CREATE TABLE IF NOT EXISTS profiles(
    room TEXT NOT NULL, member INTEGER NOT NULL, species TEXT NOT NULL,
    nickname TEXT NOT NULL, personality TEXT NOT NULL, PRIMARY KEY(room,member)
  );
  CREATE TABLE IF NOT EXISTS camp_baskets(
    room TEXT PRIMARY KEY, items TEXT NOT NULL, pickedBy INTEGER,
    note TEXT NOT NULL DEFAULT '', updatedAt INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'picking', version INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS camp_dishes(
    id TEXT PRIMARY KEY, room TEXT NOT NULL, stage INTEGER NOT NULL DEFAULT 2, recipeId TEXT NOT NULL,
    dishName TEXT NOT NULL, ingredientsUsed TEXT NOT NULL,
    pickedBy INTEGER NOT NULL, cookedBy INTEGER NOT NULL,
    cookedAt INTEGER NOT NULL, note TEXT, tableSlotIndex INTEGER NOT NULL,
    onTable INTEGER NOT NULL DEFAULT 1, reviews TEXT NOT NULL DEFAULT '[]'
  );
  CREATE INDEX IF NOT EXISTS camp_dishes_room ON camp_dishes(room,cookedAt DESC);
  CREATE TABLE IF NOT EXISTS user_spaces(
    owner_id TEXT PRIMARY KEY,
    home_data TEXT NOT NULL DEFAULT '{}',
    yard_data TEXT NOT NULL DEFAULT '{}',
    visit_consent INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS shared_souvenirs(
    pair_id TEXT NOT NULL,
    spot_id TEXT NOT NULL,
    pick_a TEXT,
    pick_b TEXT,
    result_id TEXT,
    updated_at INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY(pair_id, spot_id)
  );`)
  // Backwards-compatible column migrations for existing SQLite databases.
  db.exec('CREATE TABLE IF NOT EXISTS save_receipts(request_id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL)')
  const journalCols = db.prepare('PRAGMA table_info(entries)').all()
  if (!journalCols.some((c) => c.name === 'version')) db.exec('ALTER TABLE entries ADD COLUMN version INTEGER NOT NULL DEFAULT 0')
  if (!journalCols.some((c) => c.name === 'mood')) db.exec('ALTER TABLE entries ADD COLUMN mood TEXT')
  if (!journalCols.some((c) => c.name === 'reply')) db.exec('ALTER TABLE entries ADD COLUMN reply TEXT')
  if (!journalCols.some((c) => c.name === 'owner_id')) db.exec('ALTER TABLE entries ADD COLUMN owner_id TEXT')
  if (!journalCols.some((c) => c.name === 'visibility'))
    db.exec("ALTER TABLE entries ADD COLUMN visibility TEXT NOT NULL DEFAULT 'shared'")
  db.exec('CREATE INDEX IF NOT EXISTS entries_owner ON entries(owner_id, visibility)')
  const dishCols = new Set(
    (db.prepare('PRAGMA table_info(camp_dishes)').all() as { name: string }[]).map((c) => c.name),
  )
  if (!dishCols.has('stage')) db.exec('ALTER TABLE camp_dishes ADD COLUMN stage INTEGER NOT NULL DEFAULT 2')
  if (!dishCols.has('onTable'))
    db.exec('ALTER TABLE camp_dishes ADD COLUMN onTable INTEGER NOT NULL DEFAULT 1')
  if (!dishCols.has('reviews'))
    db.exec("ALTER TABLE camp_dishes ADD COLUMN reviews TEXT NOT NULL DEFAULT '[]'")
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='camp_stage_baskets'").get()) {
    db.exec(`BEGIN IMMEDIATE;
      CREATE TABLE camp_stage_baskets(
        room TEXT NOT NULL, stage INTEGER NOT NULL, items TEXT NOT NULL, pickedBy INTEGER,
        note TEXT NOT NULL DEFAULT '', updatedAt INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'picking', version INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY(room, stage)
      );
      INSERT OR IGNORE INTO camp_stage_baskets(room,stage,items,pickedBy,note,updatedAt,status,version)
      SELECT room,2,items,pickedBy,note,updatedAt,status,version FROM camp_baskets;
      COMMIT;`)
  }
  // Copy the single pot once. Keep the old table intact, never re-import a harvested plant.
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='garden_beds'").get()) {
    db.exec(`BEGIN IMMEDIATE;
      CREATE TABLE garden_beds(room TEXT NOT NULL,bed INTEGER NOT NULL,id TEXT NOT NULL,flowerId TEXT NOT NULL,planter INTEGER NOT NULL,bloomAt INTEGER,PRIMARY KEY(room,bed));
      INSERT INTO garden_beds SELECT room,0,id,flowerId,planter,bloomAt FROM gardens;
      COMMIT;`)
  }
  db.exec('CREATE TABLE IF NOT EXISTS garden_life(room TEXT PRIMARY KEY, data TEXT NOT NULL)')
  db.exec('CREATE TABLE IF NOT EXISTS homes(room TEXT PRIMARY KEY, data TEXT NOT NULL)')
  db.exec(
    'CREATE TABLE IF NOT EXISTS garden_goods(room TEXT NOT NULL,member INTEGER NOT NULL,item TEXT NOT NULL,PRIMARY KEY(room,member,item))',
  )
  db.exec(
    'CREATE TABLE IF NOT EXISTS furniture_goods(room TEXT NOT NULL,member INTEGER NOT NULL,item TEXT NOT NULL,PRIMARY KEY(room,member,item))',
  )
  db.exec(`CREATE TABLE IF NOT EXISTS star_letters (
    room TEXT PRIMARY KEY, round INTEGER NOT NULL, first TEXT, second TEXT, memory TEXT
  )`)
  db.exec(`CREATE TABLE IF NOT EXISTS star_discoveries (
    room TEXT NOT NULL, id TEXT NOT NULL, role INTEGER NOT NULL, day TEXT NOT NULL,
    PRIMARY KEY(room,id,role)
  )`)
  db.exec(`CREATE TABLE IF NOT EXISTS sky_collection (
    room TEXT NOT NULL,event TEXT NOT NULL,day TEXT NOT NULL,PRIMARY KEY(room,event));
    CREATE TABLE IF NOT EXISTS sky_lamps (room TEXT PRIMARY KEY,target TEXT NOT NULL);`)
}
