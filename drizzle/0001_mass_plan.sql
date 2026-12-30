CREATE TABLE IF NOT EXISTS mass_plan (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  version INTEGER NOT NULL CHECK (version >= 1),
  slots TEXT NOT NULL CHECK (json_valid(slots) AND json_type(slots) = 'object'),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
