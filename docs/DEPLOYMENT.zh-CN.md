# Tonalis Press — 部署与运维完全指南

[English](./DEPLOYMENT.md) | [简体中文](./DEPLOYMENT.zh-CN.md) · [返回中文介绍](../README.zh-CN.md)

本文档涵盖 **Tonalis Press** 从零命令行一键部署到 Cloudflare Workers + D1，以及自定义域名、可选 R2 图床、Turnstile、Cloudflare Access 零信任集成与数据备份的全部操作步骤。

---

## 方式一：Cloudflare 一键部署（零命令行，推荐）

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/xyzckl/tonalis-press)

### 第 1 步：授权并自动创建资源
1. 点击上方 **Deploy to Cloudflare** 按钮（请确保链接已指向你自己的公开/Fork GitHub 仓库）。
2. 登录你的 Cloudflare 账号并授权连接 GitHub / GitLab。
3. Cloudflare 会自动解析 [`wrangler.jsonc`](../wrangler.jsonc) 并完成全部基础设施编排：
   - 将仓库克隆到你的 GitHub 账号下；
   - 自动新建并绑定名为 `DB` 的 **Cloudflare D1** 数据库；
   - 自动执行 [`package.json`](../package.json) 中的 `deploy` 脚本：
     ```bash
     npm run build:client && npm run db:migrate:remote && wrangler deploy
     ```
     自动完成前台/后台构建、对新 D1 数据库执行 `migrations/0001_initial.sql` 表结构迁移并上线 Worker。

### 第 2 步：手动填写高强度密钥（严禁预填默认密码）
> **零默认口令安全保障**：仓库中的 `.dev.vars.example` 刻意将 `ADMIN_PASSWORD=` 与 `SESSION_SECRET=` 留空，因此 Cloudflare 一键部署表单**绝不会**预填任何弱口令或示例占位值；同时 Worker 运行时也会主动拦截空值、不足 8 位或常见占位符密钥（返回 HTTP `503` 拒绝登录）。

请在一键部署表单中（或部署后在 **Cloudflare 控制台 → Workers & Pages → `tonalis-press` → Settings → Variables and Secrets** 中）自行填写以下加密密钥：

| 密钥名称 | 是否必填 | 说明 |
| :--- | :---: | :--- |
| `ADMIN_PASSWORD` | **必填** | 管理员登录密码（底层使用 SHA-256 + 常量时间比对防侧信道泄露）。 |
| `SESSION_SECRET` | **必填** | 64 位随机十六进制字符串，用于 HMAC-SHA256 签名签发会话 Cookie。 |
| `TURNSTILE_SITE_KEY` | 可选 | Cloudflare Turnstile 站点密钥，用于登录页人机校验。 |
| `TURNSTILE_SECRET_KEY` | 可选 | Cloudflare Turnstile 服务端校验密钥。 |

可在本地终端快速生成安全的 `SESSION_SECRET`：
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 第 3 步：完成鉴权三步首次引导
1. 访问 `https://<你的Worker地址>/`：未初始化前仅显示中性「Tonalis Press 站点待初始化」卡片，并自动输出 `noindex` 防止空壳被搜索引擎收录。
2. 访问 `https://<你的Worker地址>/admin`，使用刚刚设置的 `ADMIN_PASSWORD` 登录。
3. 按页面提示完成三步引导：
   - **① 站点身份与取色风格**：填写站名、主域名、可选 Logo 与钝角外框、初始 Monet 种子色及衍生算法；
   - **② 选择起手模板**：一键生成首页，同时自动创建完全可编辑的自定义 MD3 404 页面；
   - **③ 确认上线**：永久关闭首次引导入口并解除首页 `noindex`。

---

## 方式二：通过 Wrangler CLI 手动部署

### 环境要求
- Node.js 20+（推荐 Node 22）
- Cloudflare 账号（Workers 与 D1 免费额度即可流畅运行）

### 操作步骤

```bash
# 1. 克隆仓库并安装依赖
git clone https://github.com/xyzckl/tonalis-press.git
cd tonalis-press
npm install

# 2. 登录 Cloudflare Wrangler
npx wrangler login

# 3. 创建 D1 数据库
npx wrangler d1 create tonalis-press-db
```

将终端返回的 `database_id` 填入本地的 `wrangler.jsonc`（注意：不要将包含个人真实 ID 的 `wrangler.jsonc` 提交回公开开源分支）：

```jsonc
"d1_databases": [
  {
    "binding": "DB",
    "database_name": "tonalis-press-db",
    "database_id": "<填入你的D1数据库ID>",
    "migrations_dir": "migrations"
  }
]
```

随后写入生产密钥并一键构建、迁移、发布：

```bash
# 4. 写入加密密钥
npx wrangler secret put ADMIN_PASSWORD
npx wrangler secret put SESSION_SECRET

# 5. 构建客户端、自动执行远端 D1 迁移并部署 Worker
npm run deploy
```

---

## 可选进阶配置

### 1. 挂载 Cloudflare R2 图床（支持后台直接上传图片）
为了确保未开通 R2 的账号也能无障碍一键部署，默认配置中未强制启用 R2。若希望在后台编辑器中直接上传配图：

1. 创建 R2 存储桶：
   ```bash
   npx wrangler r2 bucket create tonalis-press-media
   ```
2. 取消 [`wrangler.jsonc`](../wrangler.jsonc) 中 `r2_buckets` 的注释：
   ```jsonc
   "r2_buckets": [
     {
       "binding": "MEDIA",
       "bucket_name": "tonalis-press-media"
     }
   ]
   ```
3. 重新执行 `npm run deploy` 后，后台各图片字段会自动出现「上传」按钮，上传图片通过 `/media/<年月>/<uuid>.<后缀>` 配合永久强缓存头分发。

### 2. 绑定自定义域名
在 **Cloudflare 控制台 → Workers & Pages → `tonalis-press` → Settings → Domains & Routes** 中点击 **Add → Custom Domain** 绑定你的域名（如 `portal.example.com`）。随后登录 `/admin` → **SEO 备份**，将「主域名 (`siteUrl`)」更新为你的 HTTPS 域名，以确保 `canonical`、`sitemap.xml`、`robots.txt`、`rss.xml` 与 `IndexNow` 全部输出正确地址。

### 3. 叠加 Cloudflare Access（Zero Trust）保护后台
Worker 天然兼容外层 Cloudflare Access（自动识别 `Cf-Access-Jwt-Assertion` 与 `Cf-Access-Authenticated-User-Email` 请求头）。你可以在 Cloudflare Zero Trust 中为 `/admin/*` 和 `/api/admin/*` 叠加 GitHub / Google / Passkey / 邮箱一次性验证码登录，实现双层防护。

### 4. 数据备份与版本升级
- **一键整站备份**：进入 `/admin` → **SEO 备份**，点击「导出完整 JSON 备份」或「导出全部页面 Markdown」，随时离线归档全部站点配置、页面区块、重定向与验证文件。
- **平滑升级**：拉取最新源码后直接执行 `npm run deploy`（或推送到绑定的 GitHub 仓库触发 Cloudflare Workers Builds 自动部署），新增迁移脚本会自动按序应用。
