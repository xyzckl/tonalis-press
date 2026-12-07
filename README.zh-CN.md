<div align="center">

# Tonalis Press

**基于 Cloudflare Workers + D1 的无服务器 Material Design 3 Expressive 响应式网页门户 CMS**

[English](./README.md) | [简体中文](./README.zh-CN.md) · [Deployment Guide (EN)](./docs/DEPLOYMENT.md) | [部署文档 (中文)](./docs/DEPLOYMENT.zh-CN.md)

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/xyzckl/tonalis-press)

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](./LICENSE)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers%20%2B%20D1-F38020?logo=cloudflare&logoColor=white)](https://developers.cloudflare.com/workers/)
[![Material Design 3](https://img.shields.io/badge/Design-Material%20Design%203%20Expressive-6750A4)](https://m3.material.io/)

</div>

---

## 实机界面预览

| Expressive 门户首页（深色 · Monet Expressive） | 组件博物馆与动效物理实验室（浅色） |
| :---: | :---: |
| ![门户首页深色模式](./docs/screenshots/portal-home-dark.png) | ![组件博物馆浅色模式](./docs/screenshots/design-preview-light.png) |

| 移动端单手友好垂直区块编辑器（`/admin`） | 视觉、Monet 取色与引擎控制面板（`/admin`） |
| :---: | :---: |
| ![后台垂直区块编辑器](./docs/screenshots/admin-block-editor.png) | ![后台 Monet 视觉工作室](./docs/screenshots/admin-monet-studio.png) |

| 完全可自定义的 MD3 404 页面（`HTTP 404`） | 320px 极窄竖屏零溢出适配 |
| :---: | :---: |
| ![自定义 MD3 404 页面](./docs/screenshots/custom-404-md3.png) | <img src="./docs/screenshots/mobile-320px-dark.png" alt="320px 移动端适配" width="240" /> |

---

## 核心特性

**Tonalis Press** 专为「动态个人/项目门户 + 新发布独立落地页」打造，采用 **Cloudflare Workers 边缘 SSR + React 19 移动端管理后台** 分治架构，同时实现满血 SEO 与原生 Pixel 级的 **Material Design 3（Material You + Material 3 Expressive）** 视觉与交互质感。

### 1. 真·官方 Monet 连续动态取色（严禁固定色板吸附）
- 直接在构建产物中内置 Google 官方开源库 [`@material/material-color-utilities`](https://github.com/material-foundation/material-color-utilities)（Apache-2.0，零外部 CDN 依赖）。
- 完整执行 `QuantizerCelebi` 聚类量化 → `Score.score` 评分链路，支持像 Pixel 壁纸设置一样从当前壁纸一键提取 **3–4 个不同侧重的候选种子色**，并在 360° 连续 HCT 色彩空间实时生成 45+ 个满足 WCAG 对比度的 MD3 色彩角色。
- 支持 `Tonal Spot`、`Expressive`、`Vibrant`、`Fidelity`、`Content`、`Neutral`、`Monochrome` 七种原生算法，全站样式表**零硬编码 `#hex` 颜色值、零传统重黑阴影**。

### 2. 全程可打断双弹簧物理引擎、12 款钝角多边形与 Material Rounded SVG 图标
- **1D/2D 速度继承积分器与 HCT 感知空间过渡**：所有交互动画保留实时位置 `x` 与瞬时速度 `v`，快速反向连点绝不清零速度或跳回起点；区分 **Spatial Spring**（轻过冲弹性交互）与 **Effects Spring**（临界阻尼 `1.0` + **Google HCT 感知色彩空间插值**，明暗与取色切换无灰段闪跳），并在 `/design-preview` 内置交互式双弹簧对比轨道。
- **12 款 64 节点参数化钝角多边形 + Material Symbols Rounded SVG**：内置 `soft-burst`、`cookie-4/7/8/9/12`、`clover-4`、`rounded-diamond`、`squircle`、`arch`、`slanted`、`pill` 十二款 Android 16 Expressive 形状与零外链圆润矢量图标，驱动低速有界的脉冲形变加载器、点击可切换的 Hero 头像框、三横线到 `×` 弹簧形变菜单、桌面导航滑行胶囊、黏性目录滑行指示器、2D 弹簧表面高光及仿 Google Photos 拖拽手势关闭的灯箱。
- **浏览器标签品牌同步**：页面标题跟随站点自定义名称，标签图标优先使用配置的 Logo；未配置时生成 Monet 配色站点字母图标。
- **后台集中性能与触觉控制**：支持管理员设定 Max FPS（`30 / 60 / 90 / 120 / 无限`）、`Page Visibility API` 切后台自动休眠、`prefers-reduced-motion` 自动收敛、以及跨端轻触觉反馈（含独立可控的 **iOS Safari `<input type="checkbox" switch>` Taptic Engine** 开关）。

### 3. 万物皆容器与多端深度适配
- 内置 **10 类标准 MD3 容器预设**：Hero 名片、Bento 项目网格（严禁 `dense` 乱序、同行等高拉伸）、Markdown 富文本（自动生成黏性目录，图片/外链/引用/代码/表格全部自动封装为 MD3 子容器）、外链书签、画廊与 View Transitions 灯箱、版本发布下载卡、代码命令卡、公告时间轴、FAQ 同步下推折叠面板、图文分栏卡。
- **Safari 液态玻璃底栏与极端视口适配**：`viewport-fit=cover` + `top: -60px; height: calc(100lvh + 180px)` 超额出血壁纸穿透底栏（绝不使用 `fixed inset-0` 截断壁纸或黑遮罩污染底栏采样），`html`/`body` 同步绑定动态 Monet 底色，并覆盖 320px 极窄竖屏布局。
- **现代浏览器基线（2024+）**：Chrome/Chromium 与 Edge 121+、Firefox 122+、Safari/iOS Safari 17.4+；较旧版本会先到 `/unsupported-browser` 更新引导页，可主动选择继续访问。移动端与桌面端均保留浏览器缩放能力。

### 4. 随时随地好改的管理后台（`/admin`）与全套 SEO / 安全闭环
- 首次部署带 `ADMIN_PASSWORD` 鉴权的 **3 步引导向导**（完成后永久锁定引导入口，未初始化前自动 `noindex`）。
- 垂直区块卡片流编辑、区块与单卡快捷显隐开关、起手模板与一键复制、草稿预览、**最近 10 次版本快照一键回滚**、可视化 404 与可配置 403/410/500 错误引导、边缘动态访问控制规则（`/admin` 豁免防误锁，附在线 UA 测试器）、**一键导出整站 JSON / Markdown 备份**。
- 后台所有页面同步应用站点名称、Logo、壁纸及 Monet 动态取色；可单独设置 `/design-preview` 组件博物馆是否公开。关闭后访客直链和 OG 图返回 404，管理员仍可通过认证后的 `?preview=1` 预览。
- 动态 `/sitemap.xml`（超 1000 条自动切换 `sitemap-index.xml`）、`/robots.txt`、`/rss.xml`、按页型自动生成 `JSON-LD`、动态 1200×630 MD3 SVG 分享图（`/og/:slug.svg`）、异步 IndexNow 推送、301 重定向与 D1 站长验证文件。
- 100% 参数化 D1 SQL、常量时间密码校验、HMAC-SHA256 `HttpOnly; Secure; SameSite=Strict` 会话、登录 IP 指数退避限流、CSRF 来源校验、每请求 CSP `nonce`、SSRF 防护与严格 XSS 清洗。

---

## 快速部署

### 方式一：一键部署到 Cloudflare Workers（推荐）

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/xyzckl/tonalis-press)

1. 点击上方 **Deploy to Cloudflare** 按钮，Cloudflare 将自动克隆仓库到你的 GitHub/GitLab、创建并绑定全新的 **D1 数据库**、构建前端产物、自动执行全部 D1 数据库迁移并上线 Worker。
2. 在一键部署表单中（密钥框默认**刻意留空，绝不预填占位值**，且 Worker 运行时也会主动拦截空值与常见弱口令）或部署后进入 **Settings → Variables and Secrets** 自行填写两个加密密钥（Secret）：
   - `ADMIN_PASSWORD`：高强度管理员登录密码（至少 8 位，建议 16 位以上）
   - `SESSION_SECRET`：64 位随机十六进制字符串（用于签发会话 Cookie，可用 `openssl rand -hex 32` 生成）
3. 访问 `https://<你的Worker域名>/admin`，输入密码完成 **三步首次初始化向导** 即可上线！

详细步骤（含 CLI 部署、可选 R2 图床挂载、自定义域名、Turnstile / Cloudflare Access 集成与备份升级）请查阅 **[中文完整部署文档](./docs/DEPLOYMENT.zh-CN.md)**。

### 方式二：本地开发与调试

```bash
# 1. 安装依赖
npm install

# 2. 配置本地开发密钥（.dev.vars 已被 .gitignore 忽略；.dev.vars.example 默认留空）
cp .dev.vars.example .dev.vars
# 编辑 .dev.vars，自行填入 ADMIN_PASSWORD（>= 8 位）与 SESSION_SECRET（如 openssl rand -hex 32）

# 3. 执行本地 D1 数据库迁移
npm run db:migrate:local

# 4. 构建客户端并启动本地 Workers 服务
npm run dev
```

本地访问地址：
- 公开前台：`http://127.0.0.1:8787/`
- MD3 组件博物馆与动效实验室：`http://127.0.0.1:8787/design-preview`
- 管理后台与首次初始化向导：`http://127.0.0.1:8787/admin`

运行构建与全量自动化测试：
```bash
npm run build   # 构建前台与后台产物 + TypeScript 严格检查
npm test        # 运行单元测试、安全校验、CSS 宪法审计与真实 SQLite 端到端测试
```

---

## 文档索引

- [English README](./README.md)
- [中文部署与运维文档](./docs/DEPLOYMENT.zh-CN.md)
- [Deployment Guide (English)](./docs/DEPLOYMENT.md)
- [贡献指南 (Contributing)](./CONTRIBUTING.md)
- [安全策略 (Security)](./SECURITY.md)
- [第三方开源许可声明](./THIRD_PARTY_LICENSES.md)

## 开源协议

本项目基于 [Apache License 2.0](./LICENSE) 开源。内置的 Google `@material/material-color-utilities` 同样遵循 Apache-2.0 协议，详见 [THIRD_PARTY_LICENSES.md](./THIRD_PARTY_LICENSES.md)。
