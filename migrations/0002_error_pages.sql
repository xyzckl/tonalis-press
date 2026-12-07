CREATE TABLE IF NOT EXISTS error_pages (
  status_code INTEGER PRIMARY KEY CHECK (status_code IN (403, 410, 500)),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  action_label TEXT NOT NULL,
  action_href TEXT NOT NULL DEFAULT '/',
  updated_at TEXT NOT NULL
);

INSERT OR IGNORE INTO error_pages (
  status_code, title, description, action_label, action_href, updated_at
) VALUES
  (403, '暂时无法访问', '你没有访问此内容的权限。', '返回首页', '/', datetime('now')),
  (410, '此内容已下线', '这个页面已被归档或永久移除。', '浏览首页', '/', datetime('now')),
  (500, '暂时遇到问题', '服务暂时无法完成请求，请稍后再试。', '返回首页', '/', datetime('now'));
