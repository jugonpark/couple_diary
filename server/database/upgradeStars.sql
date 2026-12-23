-- Run as schema owner before upgrading an existing installation. Grant the existing app role DML on these tables.
BEGIN;
CREATE TABLE IF NOT EXISTS star_wallets(scope TEXT NOT NULL, owner TEXT NOT NULL, balance BIGINT NOT NULL CHECK(balance>=0), data TEXT NOT NULL, revision BIGINT NOT NULL DEFAULT 0, PRIMARY KEY(scope,owner));
CREATE TABLE IF NOT EXISTS star_entries(scope TEXT NOT NULL, owner TEXT NOT NULL, receipt TEXT NOT NULL, reason TEXT NOT NULL, amount BIGINT NOT NULL, created BIGINT NOT NULL, PRIMARY KEY(scope,owner,receipt));
-- Only accounts present before the cutover are eligible for a browser-only legacy save.
INSERT INTO star_entries(scope,owner,receipt,reason,amount,created)
SELECT 'account',id,'eligible','cutover',0,(EXTRACT(EPOCH FROM CURRENT_TIMESTAMP)*1000)::BIGINT FROM accounts
WHERE NOT EXISTS (SELECT 1 FROM star_entries WHERE receipt='migration-v1' AND scope='system')
ON CONFLICT DO NOTHING;
INSERT INTO star_entries VALUES ('system','schema','migration-v1','cutover',0,0) ON CONFLICT DO NOTHING;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='diary_app') THEN
    GRANT SELECT, INSERT, UPDATE ON star_wallets TO diary_app;
    GRANT SELECT, INSERT ON star_entries TO diary_app;
  END IF;
END $$;
COMMIT;
