# Contributing to Tonalis Press / 贡献指南

Thank you for your interest in contributing to **Tonalis Press**!  
感谢你对 **Tonalis Press** 的关注与贡献！

---

## Development Setup / 本地开发环境

```bash
npm install
cp .dev.vars.example .dev.vars
npm run db:migrate:local
npm run dev
```

Before opening a Pull Request, ensure all builds, type checks, and tests pass:
```bash
npm run build
npm test
```

## Non-Negotiable Architecture & Design Rules / 核心设计红线

1. **Zero Hardcoded Colors (`#hex`) in Stylesheets**: All colors in `src/styles/*.css` and `src/admin/admin.css` must come from Google `@material/material-color-utilities` Monet CSS custom properties (`--md-sys-color-*`).
2. **Continuous Interruptible Physics**: Never replace interactive spring animations with irreversible CSS `@keyframes` or reset spring velocity on reversal.
3. **Strict Layout Order & Safari 26 Safety**: Never introduce `grid-auto-flow: dense`, `column-count` masonry, `position: fixed; inset: 0` wallpapers, or persistent invisible `opacity: 0` fixed scrims.
4. **Security First**: All D1 SQL queries must use parameterized `prepare().bind()`. All SSR output must escape HTML and sanitize URLs. Never commit personal domains, IDs, `.dev.vars`, or preset `access_rules`.

## Pull Request Checklist / 提交检查清单

- [ ] `npm run build` succeeds with zero TypeScript errors.
- [ ] `npm test` passes (including CSS compliance & SQLite Worker E2E tests).
- [ ] Visual changes verified on desktop, `320px` narrow mobile, and short landscape viewports.
- [ ] Zero personal data, secrets, or real D1 `database_id` committed.
