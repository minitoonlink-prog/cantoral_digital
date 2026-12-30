CREATE TABLE IF NOT EXISTS songs (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  moment TEXT NOT NULL,
  song_key TEXT NOT NULL,
  body TEXT NOT NULL,
  seasons TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  deleted INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS song_changes (
  revision INTEGER PRIMARY KEY AUTOINCREMENT,
  song_id TEXT NOT NULL
);
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS songs_insert_change AFTER INSERT ON songs
BEGIN
  INSERT INTO song_changes(song_id) VALUES (NEW.id);
END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS songs_update_change AFTER UPDATE ON songs
BEGIN
  INSERT INTO song_changes(song_id) VALUES (NEW.id);
END;
