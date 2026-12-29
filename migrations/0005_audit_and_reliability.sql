-- Tonalis Press Incremental Migration 0005: Security Audit Trail, Media Integrity & Schema Guard
-- Strictly additive & idempotent (IF NOT EXISTS) so existing deployed D1 databases upgrade with zero data loss.

CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id TEXT PRIMARY KEY,
  action TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('auth', 'page', 'settings', 'security', 'media', 'backup', 'system')),
  outcome TEXT NOT NULL CHECK (outcome IN ('success', 'failure', 'blocked')),
  actor_ip_hash TEXT NOT NULL DEFAULT '',
  target_type TEXT NOT NULL DEFAULT '',
  target_id TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  details_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON admin_audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_category ON admin_audit_logs (category, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON admin_audit_logs (action, created_at DESC);

CREATE TABLE IF NOT EXISTS media_integrity (
  asset_id TEXT PRIMARY KEY,
  sha256_hex TEXT NOT NULL,
  width INTEGER NOT NULL DEFAULT 0,
  height INTEGER NOT NULL DEFAULT 0,
  detected_mime TEXT NOT NULL DEFAULT '',
  sanitized INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  FOREIGN KEY (asset_id) REFERENCES media_library(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_media_integrity_sha256 ON media_integrity (sha256_hex);

CREATE TABLE IF NOT EXISTS schema_migrations_log (
  version TEXT PRIMARY KEY,
  description TEXT NOT NULL DEFAULT '',
  applied_at TEXT NOT NULL
);

INSERT OR IGNORE INTO schema_migrations_log (version, description, applied_at)
VALUES ('0005_audit_and_reliability', 'Admin audit logs, media integrity metadata, and migration guard table', datetime('now'));
