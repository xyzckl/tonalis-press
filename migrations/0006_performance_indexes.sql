-- Additive performance indexes for hot Worker SSR, Auth rate-limit, Stats & Audit queries.
-- Strictly idempotent (CREATE INDEX IF NOT EXISTS); never alters or drops existing tables/data.

CREATE INDEX IF NOT EXISTS idx_pages_page_type ON pages(page_type);
CREATE INDEX IF NOT EXISTS idx_access_rules_enabled_priority_updated ON access_rules(enabled, priority ASC, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_login_attempts_updated_locked ON login_attempts(updated_at, locked_until);
CREATE INDEX IF NOT EXISTS idx_daily_stats_day_path_views ON daily_stats(day, path, views);
CREATE INDEX IF NOT EXISTS idx_admin_audit_outcome_created ON admin_audit_logs(outcome, created_at DESC);
