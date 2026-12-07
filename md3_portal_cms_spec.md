# Tonalis Press — 无服务器 Material Design 3 响应式网页门户 CMS 架构与设计规格书

> 本文档为 **Tonalis Press**（仓库标识建议：`tonalis-press`）的核心开发与设计规格书，可直接提供给 IDE 中的 AI 编程助手（如 Gemini）执行。所有架构边界、视觉标准、动效还原要求、移动端浏览器适配、安全红线与分阶段验收标准均视为强制约束，实现过程中不得擅自降级为普通圆角卡片模板、预设固定色板或静态写死方案。

---

## 1. 项目定位与核心设计哲学

**Tonalis Press** 是一个完全独立的、基于 **Cloudflare Workers + D1**（可选挂载 R2）构建的无服务器响应式网页门户 CMS。视觉与交互全面对标 **Pixel 手机原生 Android 的完整 Material Design 3（Material You + Material 3 Expressive）**。

### 核心目标与红线
1. **面向“网页门户 + 新发布落地页”的动态建站**：支持随时随地通过手机或电脑浏览器登录后台重建首页、增删内容容器、为每个新项目/新发布创建独立语义路径（自定义 Slug）的响应式页面，并支持完全自定义 404 页面，彻底摆脱静态网页难以修改的烦恼。
2. **极致全局 Material Design 3（核心差异化）**：不是“动态取色 + 普通圆角矩形”的粗劣模仿，而是完整还原 **Google 官方 Monet 连续动态取色、多边形小钝角 Android 容器、70/25/5 色块节奏、同心圆角、多边形旋转与形变动画、容器变换（Container Transform）、全程可打断双弹簧物理引擎、跨端轻触觉反馈与统一字体阶梯**。
3. **万物皆容器**：任何添加到页面的元素（图片、外链、文件发布、代码块、引用等）均自动转化为符合统一圆角、色彩调校与字体规范的 MD3 容器，杜绝裸露 HTML 元素破坏视觉一致性。
4. **Apple 式克制的控制权边界**：前台面对访客实行强主张设计，直接呈现站长调校完毕的成品，**访客端仅保留二态深浅色切换**（可选双语切换），禁止向前台暴露繁杂的主题/毛玻璃/特效滑块；所有视觉、布局、渲染帧率、触觉开关、访问控制与 SEO 参数全部收口于管理员后台。
5. **代码与个人内容彻底隔离（原生开源友好）**：Git 仓库仅包含 **Tonalis Press** 通用引擎代码与中性默认占位（未初始化时默认站名显示 `Tonalis Press`），零硬编码任何个人站点名称、域名、Logo、壁纸、SEO 文案、验证文件、统计代码或访问控制规则。所有站点数据均存于 D1 与 Cloudflare Secrets，可直接公开开源并支持一键部署到 Cloudflare，无需维护单独的脱敏分支。

---

## 2. 技术栈与渲染架构（Edge SSR + Admin SPA）

为同时兼顾**满血搜索引擎索引优化（SEO）**与**顺滑的动态后台体验**，采用前后台分治架构，**禁止将公开前台做成依赖客户端 JS 渲染的纯 SPA**：

| 模块 | 渲染模式 | 职责与技术要点 |
| :--- | :--- | :--- |
| 公开前台（`/`, `/:slug`, `/tags/:slug`） | Cloudflare Workers 边缘 SSR | Worker 在边缘先执行访问控制规则校验，通过后从 D1（配合 Cloudflare Cache API）读取数据并输出完整语义化 HTML、动态 `<meta>`、`canonical` 与 `JSON-LD`。首屏不依赖 JS 即可被任何爬虫完整抓取；浏览器端按需轻量挂载 Monet 动态取色、物理弹簧、容器变换与触觉反馈。 |
| 管理后台（`/admin/*`） | 独立 React 19 SPA | 移动端单手友好管理界面，无需 SEO，专注垂直卡片流编辑体验与实时预览。 |
| 数据存储 | Cloudflare D1（SQLite） | 统一存储站点配置、页面与区块 JSON（含自定义 404 页面）、历史快照、分类标签、301 重定向、站长验证文件与访问控制规则；所有表主键采用不可变 UUID。 |
| 多媒体存储（可选推荐） | Cloudflare R2 | 承载页面配图、画廊图片与自定义 OG 封面图，配长缓存头；避免将大体积二进制图片塞入 D1。 |
| 边缘缓存 | Cloudflare Cache API | 缓存边缘 SSR 生成的公开 HTML、`sitemap.xml`、`robots.txt`、`rss.xml`；后台执行保存、发布、删除或全局设置变更时，Worker 同步精准失效对应页面、首页与 Sitemap 缓存。 |

---

## 3. 极致 Material Design 3 视觉与动效宪法

IDE 实现前端时必须严格遵守以下视觉与动效规格，**禁止在样式表中出现任何硬编码 `#hex` 颜色值或传统重黑阴影**。

### 3.1 真·完全动态取色（内置 Google 官方库，严禁固定色板吸附）
- **内置官方开源库（零外部 CDN 依赖）**：必须将 Google 官方开源的 **`@material/material-color-utilities`**（Apache-2.0 协议）直接包含在项目内（可通过 `npm` 依赖直接打包进构建产物，或将官方 TypeScript 核心源码 vendoring 至 `src/vendor/material-color-utilities/`，并完整保留原文件顶部的 Google LLC 版权头及 Apache-2.0 `LICENSE` 文件）。
- **严禁固定色板近似匹配**：绝对禁止在代码中预设 4–5 套固定主题色并做近似颜色吸附。必须走完整的官方 Monet 算法链路：通过 `QuantizerCelebi` 对壁纸执行像素聚类量化 → 通过 `Score.score` 提取连续 360° 色相的真实种子色（Seed Color）→ 在 HCT 色彩空间下实时数学推演完整 40+ 个 MD3 色彩角色，确保明暗模式下均满足 WCAG 对比度标准。
- **后台可调视觉参数**：
  - 壁纸来源：支持静态图片 URL、动态随机图接口或纯色模式。
  - 取色控制：动态壁纸取色总开关、手动指定任意种子色、支持像 Pixel 壁纸设置一样从当前壁纸自动提取 **3–4 个不同侧重的候选种子色**供管理员点选。
  - 衍生算法切换：支持官方 `Tonal Spot`（经典平衡）、`Expressive`（大胆撞色表现力）、`Vibrant`（高饱和活力）、`Fidelity`（忠实壁纸原色）等原生算法模式。
  - 表面氛围：可调对比度档位、背景模糊度、暗化遮罩强度、卡片表面透明度。
- **首屏防闪烁**：SSR 输出 HTML 时自带 D1 中缓存的兜底 MD3 Token，首屏文字秒出不白屏，壁纸加载并提取完成后通过 Effects Spring 平滑过渡色彩。

### 3.2 70 / 25 / 5 原生色块节奏（Color Blocking）
效仿 Pixel 原生系统设置与桌面小组件的色块层次感，所有层级严格通过 MD3 五级表面阶梯与柔和色块区分：
- **底层画布（Canvas）**：`surface` 或透出模糊壁纸的半透明 `surface-dim`。
- **常规内容块（约 70%）**：长文、普通列表与常规卡片使用 `surface-container-low` 与 `surface-container`，配极轻 `outline-variant` 轮廓。
- **三色柔和色块穿插（约 25%）**：
  - `primary-container`：用于 Hero 核心区、置顶重要发布卡、当前激活的导航胶囊。
  - `secondary-container`：用于分类筛选胶囊、次级功能入口、常规状态徽章。
  - `tertiary-container`：用于视觉点睛，如钝角多边形图标托盘、新发布角标、Bento 网格中的 1–2 张重点推荐小卡。
- **高饱和焦点动作（不超过 5%）**：仅页面最核心的 1–2 个主操作按钮使用 `primary` + `on-primary`，绝不滥用。

### 3.3 多边形小钝角容器库（Expressive Shapes）与同心圆角
- **预定义 SVG 钝角多边形形状库**：内置标准化 SVG `clip-path` / 形状原语，包含 4 边圆角星（Soft Burst / Clover）、8 边扇贝饼干形（Cookie-8）、12 边圆润钝角多边形（Cookie-12）、圆角菱形、超椭圆（Squircle）、拱形（Arch）、全圆胶囊（Pill）。
- **克制的 80 / 20 搭配纪律**：
  - **规矩大圆角 / 超椭圆（80%）**：大段文字、文章正文、Bento 项目主卡片，保证阅读秩序与扫描效率。
  - **多边形小钝角容器（20%，做视觉锚点）**：专门用于站点头像/Logo 托盘、项目卡片图标底座、版本号/新发布徽章、加载指示器、特色封面裁剪框与 404 主视觉装饰。
- **同心圆角公式（Concentric Corners）**：所有嵌套容器严格满足 `内圆角 = 外圆角 - 内边距`（例如外卡片 `28px` 圆角、内边距 `12px`，内部图片或子块圆角自动为 `16px`），杜绝圆角打架。

### 3.4 极致原生动效体系（Pixel / Material 3 Expressive、全程可打断与触觉反馈）
动效是 **Tonalis Press** 区别于普通套壳网站的核心灵魂，必须完整还原以下规范，且全部物理循环统一接入后台 Max FPS 节流器：

1. **全程可打断与速度继承（Continuous Interruptibility — 最高优先级铁律）**
   - **绝不允许动效中断、跳变或重置**：所有交互驱动的弹簧动画（顶栏菜单展开/收起、弹窗、手风琴、按压圆角收缩、分段滑块、多边形悬停旋转/形变、卡片悬停浮起）必须由**有状态的物理弹簧积分器**驱动，实时保留当前位置 `x` 与瞬时速度 `v`。
   - **反向操作无缝接管**：当任意动画运行到中途被反向触发（如快速连点折叠菜单、弹窗展开一半立刻点击关闭、鼠标高速扫过多个卡片、连续快速切换 Tab），引擎**绝不清零速度、绝不跳回起点**，仅平滑更新目标值 `target`，沿原有惯性顺滑减速并转向新目标，彻底消灭卡顿、瞬移、闪烁或半路卡死。
   - **禁止不可打断的硬切实现**：可打断交互严禁使用不可逆的 `CSS @keyframes` 或动画中途直接 `display: none` 硬切隐藏；所有可打断容器均维护单实例动画句柄，并在动画真正稳定归零后才卸载/隐藏节点（同时满足 Safari 26 清理隐藏 fixed 遮罩的要求）。
   - **View Transitions 防竞态**：快速连续触发卡片展开或灯箱切换时，若前一个 `ViewTransition` 尚未结束，安全跳过旧过渡并立即平滑接管最新目标，避免画面冻结或控制台报错。
2. **多边形钝角旋转与连续形变（Expressive Polygon Rotation & Morphing）**
   - **MD3 Expressive 加载指示器**：还原原生 Android 16 经典的动态几何加载器——容器在多个钝角多边形（如圆角四叶草 → 8 边扇贝饼干 → 12 边钝角圆 → 胶囊菱形）之间一边连续旋转、一边通过平滑路径插值执行弹性形变（Shape Morphing）。
   - **头像 / Logo 钝角外框微动效**：Hero 区或站点 Logo 的钝角多边形外框支持极低速平滑自转（悬停时平滑提速或切换至另一款钝角形态，移开时按速度继承平稳减速回归），既有生命力又不干扰阅读。
   - **图标托盘悬停微旋与形变**：Bento 卡片内的钝角多边形图标底座，在卡片悬停时执行轻微角度旋转（如 `12° – 18°`）并向相邻钝角形状平滑形变，松开或移开时随时可打断并经空间弹簧回弹。
3. **按压圆角收缩与状态形变（Interactive Shape Morphing）**
   - **按压瞬时收紧**：全圆胶囊按钮（`9999px`）或大圆角主卡片（`28px`）在按下瞬间，通过高刚度空间弹簧将圆角平滑收缩为更紧致的圆角矩形（如 `12px`），松手或划出时随时可打断并带轻微过冲弹回原状，模拟原生 Android 触控按压手感。
   - **激活态形态切换**：导航栏项目、筛选标签或分段按钮在“未选中（圆角矩形）”与“选中（全圆胶囊）”之间执行连续可打断的圆角形变。
4. **容器变换（Container Transform）与共享轴过渡（Shared Axis）**
   - **容器变换**：基于浏览器原生 **View Transitions API**（`document.startViewTransition` + `view-transition-name`），点击门户项目卡进入详情页或点击图片打开灯箱时，由**原卡片容器本身平滑放大、圆角过渡、展开为目标视图**，关闭时精准缩回原卡片坐标；不支持的旧浏览器自动降级为柔和缩放淡入。
   - **共享轴切换（Shared Axis X / Y / Z）**：页面路由跳转、标签筛选或后台切 Tab 时，新旧内容沿水平或纵深轴线伴随轻微位移（`16px – 24px`）与透明度交替，建立清晰的空间方向感。
   - **紧凑错峰入场（Staggered Entrance）**：Bento 卡片网格首次进入视口时按行/列执行极短步进延迟（`25ms – 40ms`）的轻量上浮弹性入场，总时长克制在 `350ms` 内，绝不拖沓。
5. **标准状态层（State Layers）与点击涟漪（Ripple）**
   - 禁止悬停或按压时随意写死新背景色，统一叠加 MD3 状态层遮罩（Hover 8%、Focus 10%、Pressed 12%）。
   - 核心按钮、卡片与导航项支持基于点击坐标向外扩散的轻量 MD3 Ripple 水波纹反馈，连点可自然叠加淡出而不互相截断。
6. **原生控件微动效与同步下推补偿**
   - **MD3 Switch**：拨动瞬间滑块先沿运动方向横向弹性拉伸，再回弹就位，内部对勾/叉号图标同步缩放交叉淡入，快速连点全程可打断。
   - **Segmented Button**：选中态胶囊底色沿容器轨道带轻微过冲弹性滑行至新选项，连续点击不同选项时胶囊滑块从当前实时位置直接丝滑转向。
   - **同步下推补偿动画**：顶部吸顶折叠菜单（移动端）、手风琴与 FAQ 面板展开/收起时，下方内容容器以同一套可打断空间弹簧曲线同步平滑下推或回缩，零遮挡、零跳动。
7. **跨端原生触觉反馈（管理员可独立为苹果用户开启）**
   - 封装统一的轻触觉触发器 `triggerHaptic()`，仅在核心交互（主按钮点击、Switch 切换、二态明暗切换、顶栏菜单展开、分段选择器切换）时克制触发，不支持设备静默忽略：
     - **后台独立控制**：管理员后台提供全局触觉总开关，以及**独立的“为苹果（iOS）用户开启触感反馈”开关**（`ios_haptics_enabled`），由站长自主决定是否为 iPhone 访客启用。
     - **iOS Safari（iOS 17.4 / 18+）实现机制**：利用 Safari 原生 `<input type="checkbox" switch>` 的 Taptic Engine 硬件触觉特性，在 DOM 中维护一个视觉隐藏（不可用 `display: none`，可用 `sr-only` 移出可视区）且绑定 `<label>` 的原生 switch 节点，在用户真实点击手势的同步回调中调用 `label.click()` 调起 iPhone 原生清脆轻震。
     - **Android（Chrome 等）实现机制**：调用标准 `navigator.vibrate(10)`（严格限制为 `8 – 12ms` 极短促轻震，禁止长震扰民）。
8. **双弹簧物理参数规范（Spatial vs. Effects Spring）**

| 弹簧类型 | 速度档位 | 阻尼比（Damping Ratio） | 刚度参考（Stiffness） | 适用场景 |
| :--- | :--- | :--- | :--- | :--- |
| Spatial Spring（空间弹簧，带轻微过冲） | Fast | `0.85 – 0.90` | 高（约 `1400`） | 按压圆角收缩、Switch 拨动、图标托盘微旋形变 |
| Spatial Spring（空间弹簧，带轻微过冲） | Default | `0.80 – 0.85` | 中（约 `700`） | 弹窗展开、分段滑块、折叠菜单同步下推、卡片错峰入场 |
| Spatial Spring（空间弹簧，带轻微过冲） | Slow | `0.85 – 0.90` | 低（约 `300`） | 容器变换展开、全屏灯箱过渡、大区块位置重排 |
| Effects Spring（效果弹簧，严禁过冲） | Default | `1.0`（临界阻尼） | 中高（约 `1600`） | 动态取色过渡、明暗模式切色、透明度、状态层与毛玻璃渐变 |

### 3.5 全局统一字体阶梯（Emphasized Type Scale）
- 全站前台与后台统一锁死字体栈：`Roboto Flex`（可变字体，西文与数字）+ `Noto Sans SC`（中文）+ `JetBrains Mono`（代码与等宽数据），启用 `font-display: swap`。
- 严格遵循 MD3 Type Scale（Display / Headline / Title / Body / Label），Hero 主标题与关键数字采用 Emphasized 高字重微紧字距表现力排版。

### 3.6 二态智能明暗切换（严禁三态循环）
- **默认自动跟随**：访客首次访问时自动读取系统 `prefers-color-scheme` 并实时监听变化。
- **纯二态开关（浅色 ⇄ 深色）**：前台开关绝不出现“自动 / 浅色 / 深色”三态循环；当前深色显示太阳图标、点击立刻变浅色，当前浅色显示月亮图标、点击立刻变深色，保证每次点击都有 100% 即时视觉反馈。
- **静默恢复跟随**：若访客手动切回与当前系统一致的模式，或操作系统后续主动发生明暗切换，静默清除手动覆盖并恢复跟随系统（或采用 `sessionStorage` 仅在当前会话生效）。
- **零闪屏（防 FOUC）**：在 SSR 输出的 `<head>` 最顶部注入极短同步脚本，首帧渲染前即写入 `data-theme`，杜绝暗色模式下刷新白屏闪烁。

---

## 4. 性能护航与管理员可调帧率

- **后台可调渲染帧率（Max FPS 自定义多档位 + 无限档）**：仅由管理员在后台统一调控，支持自定义多个档位（如 `30fps` 省电档、`60fps` 标准流畅档、`90fps` / `120fps` 高刷档、以及 **`Unlimited / 无限` 档**——不限制帧率，完全跟随设备屏幕原生刷新率），所有物理弹簧引擎与旋转形变循环统一受其节流。该项绝不向前台访客暴露。
- **三道隐形性能护航（无需访客手动开关）**：
  1. **失焦自动休眠**：基于 `Page Visibility API`，标签页切至后台或设备锁屏时自动挂起所有弹簧动画与旋转循环，回到页面瞬间恢复。
  2. **单层毛玻璃纪律**：避免移动端 GPU 过热掉帧，仅在顶栏、弹窗和最外层主卡片使用单层 `backdrop-filter: blur()`；主卡片内部嵌套的所有子容器（图片框、书签卡、钝角图标托盘等）一律使用纯 MD3 Tonal 实色阶，严禁多层嵌套模糊。
  3. **静默尊重系统减弱动效**：检测到 `prefers-reduced-motion: reduce` 时，自动收敛多边形持续旋转、大幅度弹簧与容器形变，转为轻量柔和过渡。

---

## 5. “万物皆容器”预设体系与多端浏览器深度适配

页面数据采用**声明式有序区块数组（Block JSON Schema）**驱动，严禁做成自由绝对定位画布，确保在任何屏幕尺寸下都保持严格的 MD3 视觉秩序。

### 5.1 完整内容容器预设清单

| 容器类型 | 典型用途 | 核心字段与 MD3 视觉规范 |
| :--- | :--- | :--- |
| Hero 名片容器 | 首页顶部或专题页头图 | 钝角多边形头像/Logo 框（带平滑可打断微旋动效）、Emphasized 主副标题、简介、主/次胶囊 CTA 按钮 |
| Bento 服务/项目网格 | 展示项目、工具、站点入口 | 响应式 1/2/3 列卡片，支持单卡 `1×1` 或重点卡 `2×1` 跨度，带钝角图标托盘（悬停微旋形变）、状态胶囊、简介与站内/外链跳转 |
| Markdown 富文本容器 | 长文介绍、项目文档、教程 | 标准 GFM + 表格 + 代码高亮 + 自动生成右侧黏性目录（移动端折叠为顶部目录胶囊） |
| 外链书签/资源卡 | 推荐外部站点、仓库或资源 | 站点图标（统一 `surface-container-high` 圆角托底）、标题、域名胶囊、简介与状态层悬停反馈 |
| 图片/画廊容器 | 单图展示、项目截图、相册 | 统一同心圆角裁剪、可选底部说明条、暗黑模式极轻柔化（防白底刺眼）、点击触发 Container Transform 灯箱放大 |
| 版本发布/下载卡 | 新项目发布与版本归档 | 版本号钝角/胶囊徽章、更新摘要、校验值（支持点击复制）、下载或演示主按钮 |
| 代码/命令展示卡 | 安装命令、部署脚本、配置片段 | `surface-container-high` 容器 + `JetBrains Mono` + 语法高亮 + 右上角一键复制胶囊 |
| 公告与更新日志 | 站点动态、版本时间轴 | 带日期节点的垂直时间轴容器，支持按级别映射 `secondary`/`tertiary`/`error` 容器色 |
| 折叠面板（FAQ） | 常见问题、免责声明、补充说明 | 展开/收起配合可打断 Spatial Spring 同步下推补偿动画 |
| 图文分栏展示卡 | 核心特性介绍、产品亮点 | 桌面端左右分栏（支持图文互换）、移动端自动垂直堆叠并保持同心圆角 |

### 5.2 正文内嵌元素自动容器化
在 Markdown 长文内部插入的任何元素均不得以裸 HTML 呈现，渲染层需自动封装为 MD3 子容器：
- 插入的图片 → 自动包装为带统一同心圆角、暗黑模式柔化与灯箱 Container Transform 交互的 MD3 媒体容器。
- 独立成行的外链 → 自动渲染为 MD3 交互式链接胶囊或外链书签容器。
- 引用块（Blockquote） → 自动转化为带强调色条与图标的 MD3 Tonal Callout 提示容器。
- 代码块与表格 → 自动包装为圆角水平可滚动的 `surface-container-high` 容器。

### 5.3 多端屏幕适配、严格顺序隔离与极端横竖屏保护
按 Material Design 3 官方窗口尺寸分级实施动态布局，字号与间距辅以 CSS `clamp()` 平滑流体缩放，同时**彻底杜绝自动排布乱序、竖屏挤出屏幕以及横屏过度拉伸或过度留白**：

1. **顶层严格分段隔离（Section-First Vertical Stack）**：
   - 页面的顶层结构**永远是严格的垂直分段流**（区块 1 → 区块 2 → 区块 3），不同功能区域（如 Hero、项目网格、公告、文章正文、FAQ）各自独立成段、边界清晰，**绝对不可能出现不同区域的内容为了凑齐网格而跑到其他区域的情况**。
2. **严禁 `grid-auto-flow: dense` 与瀑布流重排**：
   - 在 Bento 网格或画廊区块内部，**明令禁止使用 `grid-auto-flow: dense` 和 CSS `column-count` 瀑布流**。所有子卡片必须严格遵守后台编排顺序（从左到右、从上到下，DOM 顺序与视觉顺序 100% 一致），绝不允许后续卡片为了“填补空洞”自动跳到前面抢位。
   - **同行等高对齐**：同一行内不同字数或内容量的卡片强制使用 `align-items: stretch` 等高拉伸，卡片底部按钮/标签栏通过 `margin-top: auto` 统一贴底对齐，彻底消除参差不齐的狗啃缺口。
   - **尾行防孤立空洞**：当某张重点卡设为横跨 2 列（`col-span-2`）且当前行剩余空间不足时，直接顺延换入下一行；若末行剩余单卡，可按区块配置自然左对齐或自动展宽填满该行，绝不破坏前后顺序。
3. **极端竖屏防溢出保护（零横向滚动条）**：
   - 所有 Grid / Flex 子容器必须显式设置 `min-width: 0`，打破浏览器默认 `min-width: auto` 导致的容器撑爆问题。
   - 所有正文、标题、URL、版本号与校验值统一启用 `overflow-wrap: anywhere; word-break: break-word`；图片与媒体强制 `max-width: 100%; height: auto`；代码块与宽表格强制包裹在容器内部独立横向滚动区（`overflow-x: auto`），确保哪怕在 `320px` 极窄竖屏或分屏窗口下，任何文本和卡片都绝不挤出屏幕。
4. **极端横屏与超宽屏防失调（安全区合并 + 容器查询）**：
   - **横屏安全区不叠加变空**：左右边距必须使用 `padding-inline: max(16px, env(safe-area-inset-left))` 与 `max(16px, env(safe-area-inset-right))`（取最大值而非相加），避免手机横屏（如 iPhone 刘海/灵动岛两侧安全区）把内容压得过窄、两边空荡荡；横屏且视口高度较矮（`max-height: 500px`）时自动收紧 Hero 纵深留白。
   - **超宽屏黄金宽度上限**：门户 Bento 区锁死最大宽度 `1200px – 1280px`；长文阅读区锁死 `760px` 正文 + `240px` 右侧黏性目录（总宽约 `1040px – 1100px`），既避免文字拉成难读的“长面条”，又不会让大屏两侧显得空旷。
   - **组件级容器查询（`@container`）**：核心卡片内部图文排布使用 CSS Container Queries 依据卡片自身实际宽度自适配，无论横屏、竖屏还是桌面缩放，单张卡片的内部比例永远协调。
5. **三档窗口尺寸分级（MD3 Window Size Classes）**：
   - **Compact（手机竖屏 `< 600px`）**：所有多列网格按原顺序无损归为单列；顶栏采用吸顶折叠菜单并配可打断同步下推补偿动画；触控热区不小于 `48px × 48px`。
   - **Medium（平板 / 折叠屏 `600px – 840px`）**：Bento 网格自动切换 2 列，长文目录折叠为顶部展开胶囊。
   - **Expanded / Large（桌面与超宽屏 `> 840px` / `> 1200px`）**：按上述黄金宽度上限居中呈现，后台仅开放语义化布局开关（宽度档位、桌面列数 1/2/3、单卡权重 1×1 或 2×1）。

### 5.4 移动端浏览器深度适配（根治 Safari 黑色大下巴、壁纸被底栏截断 & 搜索栏收起位移）
针对 iOS Safari 中“壁纸容器始终把底栏当成屏幕底部、导致液态玻璃底栏下方出现纯黑大下巴”的顽疾，以及各类移动浏览器滑动时搜索栏收起引发的布局位移，必须严格执行以下 5 条硬性规范：

1. **强制开启全屏安全区延展（`viewport-fit=cover`）**：
   - `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">` 缺一不可，否则页面被硬截断在安全区上方，底栏下方必现纯色大下巴。
2. **禁止使用 `position: fixed; inset: 0` / `bottom: 0` 定位壁纸容器（突破底栏截断的核心）**：
   - 在 iOS Safari 的 WebKit 布局机制中，`position: fixed; bottom: 0`（含 `inset: 0`）会将底部锚定在**工具栏上沿**而非物理屏幕底边，导致壁纸永远止步于底栏上方、底栏下方露黑。
   - **正确壁纸实现**：严禁写 `bottom: 0` 或 `100vh`，必须改为 `position: fixed; top: -60px; left: 0; right: 0; bottom: auto; height: calc(100lvh + 180px);`（向上下超额出血覆盖物理全屏、底栏背后及弹性下拉回弹区），确保壁纸真正穿透到液态玻璃底栏后方，且搜索栏伸缩时壁纸纹丝不动。
3. **强制同步根画布 `html` / `body` 动态底色（兜底彻底消灭死黑）**：
   - WebKit 仅保证 `html` / `body` 根画布背景会绘制到安全区底层与弹性回弹区，且 Safari 26 液态玻璃底栏不再依赖 `<meta name="theme-color">`，而是直接采样 `html` 与 `body` 的 `background-color`。
   - 因此 `html` 与 `body` **严禁设为 `transparent` 或默认纯黑 `#000000`**，必须显式绑定当前 Monet 动态取色生成的带色调 MD3 底色（`var(--md-sys-color-surface)`，并可同步写入 `<meta name="theme-color">` 兼容旧版 Safari 与 Android Chrome）。即便在极端滚屏瞬间，底栏背后也永远是与壁纸融为一体的同色调画布，绝不发黑。
4. **杜绝 `fixed` 暗化层与隐藏遮罩污染底栏采样**：
   - **禁止**使用单独的全屏 `position: fixed; inset: 0; background: rgba(0,0,0,...)` 黑遮罩盖在壁纸上，也禁止让关闭后的弹窗遮罩以 `opacity: 0; pointer-events: none` 常驻 DOM——Safari 26 扫描靠近底边的 `fixed` 元素时会将其直接采样成纯黑大下巴。
   - **正确做法**：壁纸暗化/模糊直接作用于壁纸自身（CSS `filter: brightness(...) blur(...)`）；弹窗/灯箱遮罩在关闭动画彻底归零后必须 **`display: none` 或直接卸载出渲染树**；固定顶栏外框本身保持透明且不直接挂 `backdrop-filter`，将毛玻璃视觉层放在内部绝对定位子元素上。
5. **内容主容器采用 `min-height: 100dvh` + 安全区留白**：
   - 主内容容器使用 `min-height: 100dvh` 并配合 `padding-top: env(safe-area-inset-top)` 与 `padding-bottom: calc(24px + env(safe-area-inset-bottom))`，既让内容自然流过液态玻璃底栏下方又留出安全阅读留白，同时严禁使用破坏原生滚动记忆和键盘弹起的 `html { overflow: hidden }` 脏 hack；`<html>` 同步声明 `color-scheme: light` / `dark`。

---

## 6. D1 数据模型、自定义 404、管理后台与首次部署引导

### 6.1 核心表结构设计
- `site_settings`：全局配置表（站名、域名、默认 SEO、Logo、导航菜单 JSON、页脚声明、壁纸与 Monet 取色算法/候选色参数、模糊度/透明度、Max FPS 档位、全局触觉开关 `haptics_enabled`、苹果设备独立触觉开关 `ios_haptics_enabled`、是否已完成首次初始化标记 `initialized`）。
- `pages`：`id`（UUID）、`slug`（自定义扁平路由，如 `home`、`tools`、`about`，以及内置特殊记录 `error-404`）、`page_type`（`home` / `page` / `post` / `error_404`）、`title`、`excerpt`、`cover_url`、`blocks_json`、`seo_title`、`seo_description`、`og_image`、`noindex`、`status`（`draft` / `published` / `archived`）、`sort_order`、`published_at`、`updated_at`。
- `page_revisions`：页面轻量历史快照表（`page_id`、`blocks_json`、`title`、`created_at`），每次保存自动留存最近 10 次版本，支持后台一键回滚。
- `taxonomies` & `page_taxonomies`：标签/分类及关联表，自动生成 `/tags/:slug` 聚合页。
- `redirects`：旧路径 301 永久重定向表（`from_path` → `to_path`），保障旧站改版不丢权重、不报 404。
- `verification_files`：自定义根路径站长验证文件表（`path` 如 `/BingSiteAuth.xml`、`content`、`content_type`），彻底避免把个人验证文件提交进 Git。
- `access_rules`：边缘访问控制规则表（`id`、`name`、`enabled`、`match_target` 如 `user_agent` / `client_hints` / `country` / `asn`、`match_mode` 如 `contains` / `regex`、`pattern`、`action` 如 `custom_404` / `status_403` / `redirect`、`action_value`、`priority`），完全由管理员后台动态维护，源码中零预置敏感规则。

### 6.2 完全可自定义的 404 错误页面
- 404 页面作为标准内置页面记录（`page_type = 'error_404'`）存于 D1，管理员在后台可像编辑普通页面一样，自由使用 MD3 钝角多边形大号 `404` 视觉块、自定义文案与返回按钮等容器预设进行搭建。
- 无论是访客访问了不存在的路径，还是命中了后台配置的访问控制拦截规则，Worker 均返回真实 `HTTP 404` 状态码、输出该自定义 MD3 404 页面，并强制附加 `X-Robots-Tag: noindex, nofollow` 与 `<meta name="robots" content="noindex">`。

### 6.3 随时随地好改的管理后台（`/admin`）
- **手机单手优先**：页面编辑采用**垂直区块卡片流**，每个容器独立折叠/展开、上移/下移，彻底摒弃移动端难用的自由拖拽画布。
- **高频操作零摩擦**：每个区块和每张项目卡片自带“显示/隐藏”快捷开关，内容临时下线时一键隐藏、恢复时一键开启，无需删改重建。
- **起手模板与页面复制**：新建页面提供“空白页 / 项目发布页 / 工具合集页 / 长文页”起手模板，并支持一键复制现有页面。
- **草稿、预览与安全网**：支持草稿态（不公开、不进 Sitemap）、保存前实时预览、最近 10 次快照一键回滚。
- **访问控制与 404 管理面板**：后台独立提供“访问控制规则”和“自定义 404 页面”编辑入口，支持一键启停单条规则、测试 UA 匹配结果并即时生效。
- **数据主权保障**：后台提供**一键导出整站配置与全部页面（JSON / Markdown 打包）**功能，随时可备份迁移。

### 6.4 带鉴权的首次部署引导（Setup Wizard）
1. 首次部署且 `initialized = 0` 时，公开首页仅展示干净的中性“**Tonalis Press** 站点待初始化”MD3 卡片，并自动输出 `noindex`，避免空壳被搜索引擎收录。
2. 点击进入引导流程前，**必须先通过环境变量 `ADMIN_PASSWORD` 登录鉴权**，防止部署后尚未操作就被外网扫描器抢先初始化。
3. 鉴权通过后走极简三步向导：**① 填写站名、主域名、Logo 与动态取色基础风格 → ② 选择起手模板创建第一个首页（同时生成默认可改的 404 页面） → ③ 完成上线并永久关闭引导入口**。

### 6.5 开源隔离检查清单
- `wrangler.jsonc` 中 `name` 默认使用 `tonalis-press`，D1 `database_id` 仅使用全零占位符，不提交自定义域名 `routes`、真实账号 ID 或私钥。
- 仓库 `public/` 目录不存放任何个人 `.ico`、个人 `sitemap.xml`、个人 `robots.txt` 或站长验证文件；`access_rules` 初始迁移表保持为空表，所有业务与访问规则均在部署后通过后台写入 D1。

---

## 7. 动态网页地图与全套搜索引擎索引优化（SEO）

- **动态 `/sitemap.xml`**：Worker 实时查询 D1 中所有 `status = 'published' AND noindex = 0 AND page_type != 'error_404'` 的首页、独立页面、文章页与标签聚合页，输出标准 XML 及精确到秒的 `<lastmod>`；页面量增长后自动切换为 `sitemap-index.xml`。
- **动态 `/robots.txt`**：明确 `Allow: /`、`Disallow: /admin`、`Disallow: /api/`，并基于站点域名动态输出 `Sitemap:` 完整地址。
- **动态 `/rss.xml`**：自动汇总已发布的新页面/文章流，便于聚合器与搜索引擎发现更新。
- **自动 `JSON-LD` 结构化数据**：边缘 SSR 按页面类型自动在 `<head>` 注入对应 Schema——首页注入 `WebSite`、项目/发布页注入 `BlogPosting` 或 `SoftwareApplication`、所有子页面自动注入 `BreadcrumbList` 面包屑导航。
- **完整元信息与动态 OG 图**：每页自动生成 `<link rel="canonical">`、Open Graph 与 Twitter Card；若页面未单独上传封面图，Worker 可按页面标题与当前 MD3 配色动态生成一张标准比例的 SVG/PNG 默认分享图。
- **主动推送（IndexNow）**：后台点击发布或更新页面时，Worker 后台异步向 IndexNow 接口推送变更 URL，加速 Bing/Yandex 收录；Google 端配合动态 `sitemap.xml` 持续抓取。

---

## 8. 全链路安全防护红线

| 安全维度 | 强制实现要求 |
| :--- | :--- |
| 边缘访问控制（静态伪装拦截） | Worker 在公开路由最前置环节读取 D1（配合内存/边缘短期缓存）中的 `access_rules`，按优先级匹配 `User-Agent`、`Sec-CH-UA*`、Cloudflare `request.cf.country` / `asn`；命中拦截规则时静默返回自定义 404 页面（HTTP 404）或指定状态码，**绝不返回“访问被拒绝/规则命中”等暴露拦截意图的响应头或文案**；管理后台 `/admin` 路由默认豁免访客拦截规则防管理员误锁自己。 |
| 防 SQL 注入 | 全站 D1 查询 100% 强制使用参数化绑定（`prepare().bind()`），严禁字符串拼接 SQL。 |
| 路由与 Slug 校验 | 页面 `slug` 强制正则白名单校验（仅小写字母、数字、连字符与规范斜杠），并内置系统保留路由黑名单（严禁覆盖 `/admin`、`/api`、`/sitemap.xml`、`/robots.txt`、`/rss.xml`、`/setup`）。 |
| 防 XSS 与 SSR 注入 | 边缘 SSR 所有文本插值严格 HTML 实体转义；Markdown 解析输出必须经过白名单清洗，严禁 `<script>`、内联事件属性（`onerror`/`onclick` 等）及 `javascript:` 伪协议链接。 |
| 受控 `<head>` 与 CSP | 站长验证与统计配置优先采用结构化字段（如验证码字符串、脚本域名）而非任意原始 HTML；全站配置严格的 `Content-Security-Policy` 响应头。 |
| 防 SSRF | 若 Worker 服务端代为 `fetch` 外部壁纸或图标元数据，强制限制协议为 `https:` 且拦截内网 IP、环回地址与私有域名。 |
| 后台鉴权与防爆破 | 密码比对使用常量时间比较（Constant-time comparison）；Session Cookie 强制 `HttpOnly`、`Secure`、`SameSite=Strict` 与 HMAC-SHA256 签名；登录接口实施按 IP 失败限流与指数退避，支持可选接入 Cloudflare Turnstile，并天然兼容外层叠加 Cloudflare Access（Zero Trust）。 |
| 防 CSRF 与安全响应头 | 所有管理端写操作校验 `Origin`/`Referer`；全站统一附加 `X-Content-Type-Options: nosniff`、`X-Frame-Options: DENY`、`Referrer-Policy: strict-origin-when-cross-origin` 与 `Strict-Transport-Security`。 |

---

## 9. 推荐给 IDE Gemini 的分阶段开发与验收路线

为防止上下文过长导致前端样式退化、动效缩水或安全细节遗漏，请严格按以下 4 个阶段逐步交付与验收：

1. **阶段一：MD3 视觉地基、经典动效与组件博物馆（先验颜值与手感）**
   - 在项目内集成 Google 官方 `@material/material-color-utilities`（保留 Apache-2.0 声明），实现连续真动态壁纸取色、多候选种子色与算法模式切换。
   - 实现完整 MD3 Token 系统、70/25/5 色块规范、SVG 钝角多边形库、同心圆角、**全程可打断且保留速度继承的双弹簧引擎**（带后台可调多档位 Max FPS 及无限档）、多边形旋转与形变加载器、按压圆角收缩、View Transitions 容器变换、跨端轻触觉反馈（含后台独立可控的 iOS `<input type="checkbox" switch>` 适配）、二态智能明暗切换、单层毛玻璃规范，以及**严格分段隔离/禁 `dense` 乱序、极端横竖屏防溢出与 `@container` 比例保护**、**禁止 `fixed inset-0` 截断壁纸、超额出血 `100lvh` 穿透 Safari 液态玻璃底栏**的移动端全屏适配。
   - 开发全部 10 类内容容器预设组件与 Markdown 内嵌自动容器化渲染器，并在本地提供 `/design-preview` 预览页进行极窄竖屏（`320px`）、横屏安全区、超宽屏及 iOS Safari 真机无黑边验收。
2. **阶段二：D1 数据层、边缘 SSR、访问控制与首次引导**
   - 编写 D1 初始迁移脚本、参数化查询层、边缘 SSR 渲染器、自定义 404 渲染与 Cache API 缓存/失效机制。
   - 实现全链路安全防护（边缘动态访问控制规则、XSS 清洗、Slug 黑名单、SSRF 防护、鉴权 Cookie、限流与安全头）以及带鉴权的首次部署引导向导。
3. **阶段三：移动端优先管理后台（`/admin`）**
   - 实现垂直区块卡片流编辑器、容器预设选择器、自定义 404 页面编辑、访问控制规则配置与 UA 测试工具、草稿/预览/发布流、快捷隐藏开关、最近 10 次版本快照回滚、起手模板与页面复制、整站视觉/取色/帧率/独立 iOS 触觉配置面板及一键导出备份。
4. **阶段四：全套 SEO 闭环与最终核验**
   - 实现动态 `sitemap.xml`、`robots.txt`、`rss.xml`、`JSON-LD`、动态 OG 图、IndexNow 推送、301 重定向与自定义验证文件路由。
   - 全量核验零个人标识与零敏感规则硬编码（开源隔离自检）、极窄竖屏零横向滚动条、iOS Safari 液态玻璃底栏零黑边与壁纸穿透、滚动零位移、暗色零闪屏与核心 Web 指标（LCP / CLS）。
