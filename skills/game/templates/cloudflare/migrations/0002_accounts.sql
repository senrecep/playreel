-- Keys of sessions and steps stand here only as SHA-256. The save of an account is a row of `saves`: there `player` is the id of the account.
CREATE TABLE accounts (id TEXT PRIMARY KEY, mail TEXT UNIQUE, born INTEGER NOT NULL);
CREATE TABLE passkeys (id TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE, key TEXT NOT NULL, alg INTEGER NOT NULL, count INTEGER NOT NULL, born INTEGER NOT NULL);
CREATE INDEX passkeys_of ON passkeys (account);
CREATE TABLE sessions (id TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE, born INTEGER NOT NULL);
CREATE INDEX sessions_of ON sessions (account);
-- A sign-in under way.
CREATE TABLE steps (id TEXT PRIMARY KEY, kind TEXT NOT NULL, account TEXT, mail TEXT, secret TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0, until INTEGER NOT NULL);
-- How often today, under keyed hashes.
CREATE TABLE counts (id TEXT PRIMARY KEY, n INTEGER NOT NULL, until INTEGER NOT NULL) WITHOUT ROWID;
CREATE TABLE feedback (id TEXT PRIMARY KEY, born INTEGER NOT NULL, version TEXT NOT NULL, text TEXT NOT NULL);
