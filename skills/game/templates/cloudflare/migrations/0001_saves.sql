CREATE TABLE saves (
  player  TEXT PRIMARY KEY,   -- SHA-256 of the cookie, so a leaked table opens no account
  rev     INTEGER NOT NULL,   -- grows by one with every save
  data    TEXT NOT NULL,
  updated INTEGER NOT NULL
) WITHOUT ROWID;
