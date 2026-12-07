-- Tonalis Press Initial D1 Schema (SQLite)
-- Open-source clean baseline: zero personal data, zero preset access rules,
-- neutral "Tonalis Press" defaults with initialized = 0.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS site_settings (
  id TEXT PRIMARY KEY,
  site_name TEXT NOT NULL DEFAULT 'Tonalis Press',
  site_tagline TEXT NOT NULL DEFAULT 'Material Design 3 Expressive Portal CMS',
  site_url TEXT NOT NULL DEFAULT '',
  logo_url TEXT NOT NULL DEFAULT '',
  logo_shape TEXT NOT NULL DEFAULT 'cookie-8',
  default_seo_title TEXT NOT NULL DEFAULT 'Tonalis Press',
  default_seo_description TEXT NOT NULL DEFAULT 'Serverless Material Design 3 Expressive web portal CMS.',
  default_og_image TEXT NOT NULL DEFAULT '',
  nav_items_json TEXT NOT NULL DEFAULT '[]',
  footer_text TEXT NOT NULL DEFAULT 'Powered by Tonalis Press',
  indexnow_key TEXT NOT NULL DEFAULT '',
  analytics_domain TEXT NOT NULL DEFAULT '',
  analytics_site_id TEXT NOT NULL DEFAULT '',
  theme_json TEXT NOT NULL,
  initialized INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pages (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  page_type TEXT NOT NULL CHECK (page_type IN ('home', 'page', 'post', 'error_404')),
  title TEXT NOT NULL,
  excerpt TEXT NOT NULL DEFAULT '',
  cover_url TEXT NOT NULL DEFAULT '',
  blocks_json TEXT NOT NULL DEFAULT '[]',
  seo_title TEXT NOT NULL DEFAULT '',
  seo_description TEXT NOT NULL DEFAULT '',
  og_image TEXT NOT NULL DEFAULT '',
  noindex INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  sort_order INTEGER NOT NULL DEFAULT 0,
  published_at TEXT,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_pages_status_type ON pages (status, page_type, sort_order);
CREATE INDEX IF NOT EXISTS idx_pages_updated_at ON pages (updated_at DESC);

CREATE TABLE IF NOT EXISTS page_revisions (
  id TEXT PRIMARY KEY,
  page_id TEXT NOT NULL,
  title TEXT NOT NULL,
  blocks_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (page_id) REFERENCES pages(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_revisions_page_created ON page_revisions (page_id, created_at DESC);

CREATE TABLE IF NOT EXISTS taxonomies (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS page_taxonomies (
  page_id TEXT NOT NULL,
  taxonomy_id TEXT NOT NULL,
  PRIMARY KEY (page_id, taxonomy_id),
  FOREIGN KEY (page_id) REFERENCES pages(id) ON DELETE CASCADE,
  FOREIGN KEY (taxonomy_id) REFERENCES taxonomies(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_page_taxonomies_tax ON page_taxonomies (taxonomy_id);

CREATE TABLE IF NOT EXISTS redirects (
  id TEXT PRIMARY KEY,
  from_path TEXT NOT NULL UNIQUE,
  to_path TEXT NOT NULL,
  status_code INTEGER NOT NULL DEFAULT 301 CHECK (status_code IN (301, 302)),
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS verification_files (
  id TEXT PRIMARY KEY,
  path TEXT NOT NULL UNIQUE,
  content TEXT NOT NULL,
  content_type TEXT NOT NULL DEFAULT 'text/plain; charset=utf-8',
  enabled INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

-- Always empty in initial migration; rules are managed strictly via Admin UI.
CREATE TABLE IF NOT EXISTS access_rules (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  match_target TEXT NOT NULL CHECK (match_target IN ('user_agent', 'client_hints', 'country', 'asn')),
  match_mode TEXT NOT NULL CHECK (match_mode IN ('contains', 'equals', 'regex')),
  pattern TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('custom_404', 'status_403', 'redirect')),
  action_value TEXT NOT NULL DEFAULT '',
  priority INTEGER NOT NULL DEFAULT 100,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_access_rules_priority ON access_rules (enabled, priority ASC);

CREATE TABLE IF NOT EXISTS login_attempts (
  ip_hash TEXT PRIMARY KEY,
  failed_count INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
