-- Tonalis Press CMS Platform Extensions:
-- - Per-page layout overrides, pinning, scheduled publishing & optional password protection
-- - Visual Media Library (tracks both R2 uploads and saved external image bookmarks)
-- - Privacy-preserving daily aggregate pageview stats (zero cookies, zero PII)

CREATE TABLE IF NOT EXISTS page_meta (
  page_id TEXT PRIMARY KEY,
  layout_override TEXT NOT NULL DEFAULT 'inherit',
  pinned INTEGER NOT NULL DEFAULT 0,
  scheduled_at TEXT,
  password_hash TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
  FOREIGN KEY (page_id) REFERENCES pages(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS media_library (
  id TEXT PRIMARY KEY,
  url TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  mime_type TEXT NOT NULL DEFAULT 'image/webp',
  size_bytes INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'r2' CHECK (source IN ('r2', 'external')),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_media_library_created ON media_library (created_at DESC);

CREATE TABLE IF NOT EXISTS daily_stats (
  day TEXT NOT NULL,
  path TEXT NOT NULL,
  views INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, path)
);

CREATE INDEX IF NOT EXISTS idx_daily_stats_day ON daily_stats (day DESC);
