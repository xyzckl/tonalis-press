/**
 * Tonalis Press — Museum Section 3: Dialogs, Snackbars, Feedback States & Upload Dropzone
 * Showcases accessible focus-trapped confirm & info modals, queued snackbar triggers,
 * empty/error/skeleton/success state cards, and an interactive file upload dropzone demo.
 */
import { renderIconSvg } from "../icons";
import { getMuseumSectionMeta, renderMuseumSectionShell } from "./catalog";

export function renderDialogsAndFeedbackSectionHtml(): string {
  const meta = getMuseumSectionMeta("museum-dialogs");

  const bodyHtml = [
    `<div class="tp-museum-grid tp-museum-grid--2">`,

    // 1. Modal Dialog Triggers & Live Readout
    `<div class="tp-card tp-tone--surface tp-museum-card">`,
    `<div class="tp-museum-card-head">`,
    `<h3 class="tp-card-title">确认对话框与信息对话框</h3>`,
    `<span class="tp-chip tp-chip--secondary">支持键盘焦点锁定</span>`,
    `</div>`,
    `<p class="tp-card-desc">用于高风险删除确认或重要信息告知。打开时锁定背景交互，按退出键或点击按钮后自动把焦点还给原按钮。</p>`,
    `<div class="tp-dialog-trigger-row">`,
    `<button type="button" class="tp-btn tp-btn--destructive tp-press-morph tp-ripple-host" data-dialog-open="demo-confirm" aria-controls="tp-dialog-demo-confirm">${renderIconSvg("trash", 16)}<span>打开确认对话框</span></button>`,
    `<button type="button" class="tp-btn tp-btn--tonal tp-press-morph tp-ripple-host" data-dialog-open="demo-info" aria-controls="tp-dialog-demo-info">${renderIconSvg("info", 16)}<span>打开信息对话框</span></button>`,
    `</div>`,
    `<div class="tp-dialog-status-stack">`,
    `<p class="tp-live-readout" data-dialog-status="demo-confirm" aria-live="polite">确认对话框：点击上方按钮体验删除确认流程</p>`,
    `<p class="tp-live-readout" data-dialog-status="demo-info" aria-live="polite">信息对话框：点击上方按钮查看说明弹窗</p>`,
    `</div>`,
    `</div>`,

    // 2. Snackbar / Notification Queue Triggers
    `<div class="tp-card tp-tone--surface tp-museum-card">`,
    `<div class="tp-museum-card-head">`,
    `<h3 class="tp-card-title">底部消息提示条与通知队列</h3>`,
    `<span class="tp-chip tp-chip--secondary">按顺序排队弹出</span>`,
    `</div>`,
    `<p class="tp-card-desc">支持普通提示、成功确认、提醒通知与常驻错误提示。悬停或聚焦到提示条时自动暂停倒计时，重要错误需手动关闭。</p>`,
    `<div class="tp-snackbar-trigger-grid">`,
    `<button type="button" class="tp-btn tp-btn--outlined tp-btn--sm tp-press-morph tp-ripple-host" data-snackbar-demo="info" data-snackbar-trigger data-snackbar-tone="info" data-snackbar-message="页面草稿已自动同步，可随时继续编辑。" data-snackbar-action="查看记录" data-snackbar-status-target="tp-snackbar-demo-status">${renderIconSvg("info", 15)}<span>普通提示</span></button>`,
    `<button type="button" class="tp-btn tp-btn--tonal tp-btn--sm tp-press-morph tp-ripple-host" data-snackbar-demo="success" data-snackbar-trigger data-snackbar-tone="success" data-snackbar-message="站点外观设置已保存并立即生效。" data-snackbar-action="撤销" data-snackbar-status-target="tp-snackbar-demo-status">${renderIconSvg("check_circle", 15)}<span>成功提示（可撤销）</span></button>`,
    `<button type="button" class="tp-btn tp-btn--outlined tp-btn--sm tp-press-morph tp-ripple-host" data-snackbar-demo="warning" data-snackbar-trigger data-snackbar-tone="warning" data-snackbar-message="有 2 张图片尚未填写替代说明，建议补充后再发布。" data-snackbar-action="去检查" data-snackbar-status-target="tp-snackbar-demo-status">${renderIconSvg("warning", 15)}<span>留意提醒</span></button>`,
    `<button type="button" class="tp-btn tp-btn--destructive tp-btn--sm tp-press-morph tp-ripple-host" data-snackbar-demo="error" data-snackbar-trigger data-snackbar-tone="error" data-snackbar-persist="true" data-snackbar-message="保存失败：网络连接已中断，请检查网络后点击重试。" data-snackbar-action="重试保存" data-snackbar-status-target="tp-snackbar-demo-status">${renderIconSvg("error", 15)}<span>常驻错误提示</span></button>`,
    `</div>`,
    `<p id="tp-snackbar-demo-status" class="tp-live-readout" aria-live="polite">连续点击多个按钮可体验消息队列依次播报。</p>`,
    `</div>`,

    // 3. Feedback State Cards (Empty / Error / Skeleton / Success Banner)
    `<div class="tp-card tp-tone--surface tp-museum-card tp-museum-card--full">`,
    `<div class="tp-museum-card-head">`,
    `<h3 class="tp-card-title">页面状态反馈卡片</h3>`,
    `<span class="tp-chip tp-chip--secondary">图标与文字双重标识</span>`,
    `</div>`,
    `<div class="tp-feedback-banner tp-feedback-banner--success" role="status">`,
    `<span class="tp-feedback-banner-icon" aria-hidden="true">${renderIconSvg("check_circle", 20)}</span>`,
    `<div class="tp-feedback-banner-body">`,
    `<strong>同步已完成</strong>`,
    `<span>所有公开页面与主题配色已完成更新，无需额外刷新操作。</span>`,
    `</div>`,
    `<span class="tp-chip tp-chip--success">${renderIconSvg("check", 13)}<span>正常</span></span>`,
    `</div>`,

    `<div class="tp-feedback-cards-grid">`,

    // Empty state
    `<div class="tp-state-card tp-state-card--empty">`,
    `<span class="tp-state-card-icon" aria-hidden="true">${renderIconSvg("folder_open", 24)}</span>`,
    `<h4 class="tp-state-card-title">当前分类还没有内容</h4>`,
    `<p class="tp-state-card-desc">你可以先新建第一篇文章，或调整筛选条件查看其他已发布的页面。</p>`,
    `<div class="tp-state-card-actions">`,
    `<button type="button" class="tp-btn tp-btn--filled tp-btn--sm tp-press-morph" data-snackbar-trigger data-snackbar-tone="info" data-snackbar-message="示例动作：已进入新建页面向导。">${renderIconSvg("plus", 15)}<span>新建内容</span></button>`,
    `</div>`,
    `</div>`,

    // Error state (explicit reason + retry + back)
    `<div class="tp-state-card tp-state-card--error" role="alert">`,
    `<span class="tp-state-card-icon tp-state-card-icon--error" aria-hidden="true">${renderIconSvg("error", 24)}</span>`,
    `<h4 class="tp-state-card-title">无法获取最新访问统计</h4>`,
    `<p class="tp-state-card-desc">请求超时或当前网络不稳定，请稍后重试，或先返回上一页继续编辑内容。</p>`,
    `<div class="tp-state-card-actions">`,
    `<button type="button" class="tp-btn tp-btn--destructive tp-btn--sm tp-press-morph" data-snackbar-trigger data-snackbar-tone="info" data-snackbar-message="正在重新获取访问统计…">${renderIconSvg("refresh", 15)}<span>重新加载</span></button>`,
    `<button type="button" class="tp-btn tp-btn--outlined tp-btn--sm tp-press-morph" data-snackbar-trigger data-snackbar-tone="info" data-snackbar-message="已返回上一视图。">${renderIconSvg("arrow_back", 15)}<span>返回上一步</span></button>`,
    `</div>`,
    `</div>`,

    // Skeleton loading card
    `<div class="tp-state-card tp-state-card--skeleton" role="status" aria-label="内容正在加载中">`,
    `<div class="tp-skel-head">`,
    `<span class="tp-skel-avatar" aria-hidden="true"></span>`,
    `<div class="tp-skel-head-lines" aria-hidden="true">`,
    `<span class="tp-wb-skeleton-bar tp-skel-w-60"></span>`,
    `<span class="tp-wb-skeleton-bar tp-skel-w-40"></span>`,
    `</div>`,
    `</div>`,
    `<div class="tp-skel-body" aria-hidden="true">`,
    `<span class="tp-wb-skeleton-bar tp-skel-w-100"></span>`,
    `<span class="tp-wb-skeleton-bar tp-skel-w-85"></span>`,
    `<span class="tp-wb-skeleton-bar tp-skel-w-50"></span>`,
    `</div>`,
    `<span class="tp-skel-caption">${renderIconSvg("loader", 14)}<span>骨架屏加载占位示例</span></span>`,
    `</div>`,

    `</div>`,
    `</div>`,

    // 4. Interactive File Upload Dropzone & Progress Demo
    `<div class="tp-card tp-tone--surface tp-museum-card tp-museum-card--full">`,
    `<div class="tp-museum-card-head">`,
    `<h3 class="tp-card-title">文件拖放上传与进度演示</h3>`,
    `<span class="tp-chip tp-chip--secondary">支持拖放、校验与中断重试</span>`,
    `</div>`,
    `<p class="tp-card-desc">将本地文件拖入虚线框，或点击“模拟上传演示”观察实时进度推进、取消上传、重新尝试与完成提示。</p>`,
    `<div class="tp-upload-dropzone" data-upload-dropzone data-max-size-mb="5" data-accept="image/*,.pdf,.md,.txt,.json" data-sample-name="文章封面预览.webp" data-sample-bytes="1428480" data-sample-mime="image/webp">`,
    `<input type="file" class="tp-sr-only" data-upload-input accept="image/*,.pdf,.md,.txt,.json" aria-label="选择需要演示上传的文件" />`,
    `<div class="tp-upload-visual">`,
    `<span class="tp-upload-icon-circle" aria-hidden="true">${renderIconSvg("cloud_upload", 26)}</span>`,
    `<div class="tp-upload-copy">`,
    `<strong class="tp-upload-status-text" data-upload-status aria-live="polite">拖拽文件到此处，或点击下方按钮开始演示</strong>`,
    `<span class="tp-upload-meta" data-upload-file-info>尚未选择文件 · 支持图片、文档与配置文件（单文件不超过 5 MB）</span>`,
    `</div>`,
    `</div>`,
    `<div class="tp-upload-progress-wrap">`,
    `<div class="tp-upload-progress-track" data-upload-progress role="progressbar" aria-label="文件上传进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">`,
    `<div class="tp-upload-progress-fill" data-upload-progress-fill></div>`,
    `</div>`,
    `<span class="tp-upload-percent tp-mono" data-upload-percent>0%</span>`,
    `</div>`,
    `<div class="tp-upload-actions">`,
    `<button type="button" class="tp-btn tp-btn--filled tp-btn--sm tp-press-morph tp-ripple-host" data-upload-simulate>${renderIconSvg("play", 15)}<span>模拟上传演示</span></button>`,
    `<button type="button" class="tp-btn tp-btn--tonal tp-btn--sm tp-press-morph tp-ripple-host" data-upload-pick>${renderIconSvg("upload", 15)}<span>选择本地文件</span></button>`,
    `<button type="button" class="tp-btn tp-btn--destructive tp-btn--sm tp-press-morph" data-upload-cancel hidden>${renderIconSvg("close", 15)}<span>取消上传</span></button>`,
    `<button type="button" class="tp-btn tp-btn--outlined tp-btn--sm tp-press-morph" data-upload-retry hidden>${renderIconSvg("refresh", 15)}<span>重试上传</span></button>`,
    `<button type="button" class="tp-btn tp-btn--text tp-btn--sm" data-upload-reset hidden><span>重置演示</span></button>`,
    `</div>`,
    `</div>`,
    `</div>`,

    `</div>`,

    // Modal DOM: Confirm Dialog
    `<div id="tp-dialog-demo-confirm" class="tp-dialog-backdrop" data-tp-dialog="demo-confirm" data-dialog-kind="alert" data-confirm-message="已确认删除示例草稿（仅演示反馈，未删除任何真实数据）。" data-cancel-message="已取消删除操作，示例草稿保持完整。" data-dismiss-message="已关闭确认对话框。" role="alertdialog" aria-modal="true" aria-labelledby="tp-dialog-confirm-title" aria-describedby="tp-dialog-confirm-desc" hidden>`,
    `<div class="tp-dialog-surface" data-dialog-surface>`,
    `<div class="tp-dialog-header">`,
    `<span class="tp-dialog-icon tp-dialog-icon--danger" aria-hidden="true">${renderIconSvg("warning", 22)}</span>`,
    `<h3 id="tp-dialog-confirm-title" class="tp-dialog-title">确认删除这条示例草稿吗？</h3>`,
    `</div>`,
    `<p id="tp-dialog-confirm-desc" class="tp-dialog-body">删除后该示例内容将从列表中移除且无法直接撤销。这里仅用于演示高风险操作的二次确认交互，不会改动你的站点数据。</p>`,
    `<div class="tp-dialog-footer">`,
    `<button type="button" class="tp-btn tp-btn--outlined tp-press-morph" data-dialog-cancel data-dialog-autofocus>取消保留</button>`,
    `<button type="button" class="tp-btn tp-btn--destructive tp-press-morph" data-dialog-confirm>${renderIconSvg("trash", 16)}<span>确认删除</span></button>`,
    `</div>`,
    `</div>`,
    `</div>`,

    // Modal DOM: Info Dialog
    `<div id="tp-dialog-demo-info" class="tp-dialog-backdrop" data-tp-dialog="demo-info" data-dialog-kind="info" data-confirm-message="已了解站点外观配置说明。" data-dismiss-message="已关闭信息对话框。" role="dialog" aria-modal="true" aria-labelledby="tp-dialog-info-title" aria-describedby="tp-dialog-info-desc" hidden>`,
    `<div class="tp-dialog-surface" data-dialog-surface>`,
    `<div class="tp-dialog-header tp-dialog-header--between">`,
    `<div class="tp-dialog-header-lead">`,
    `<span class="tp-dialog-icon tp-dialog-icon--info" aria-hidden="true">${renderIconSvg("info", 22)}</span>`,
    `<h3 id="tp-dialog-info-title" class="tp-dialog-title">关于实时主题配色</h3>`,
    `</div>`,
    `<button type="button" class="tp-icon-btn tp-icon-btn--sm" data-dialog-close aria-label="关闭对话框">${renderIconSvg("close", 16)}</button>`,
    `</div>`,
    `<div id="tp-dialog-info-desc" class="tp-dialog-body">`,
    `<p>切换页面顶部的浅色与深色开关，或在上方的主题基础颜色圆点中选择其他色彩，本对话框与整页控件都会自动重新配对文字与底面对比度。</p>`,
    `<ul class="tp-dialog-list">`,
    `<li>支持键盘连续按 Tab 键在弹窗内部循环切换焦点</li>`,
    `<li>支持按退出键或点击遮罩空白处快速关闭</li>`,
    `</ul>`,
    `</div>`,
    `<div class="tp-dialog-footer">`,
    `<button type="button" class="tp-btn tp-btn--filled tp-press-morph" data-dialog-confirm data-dialog-autofocus>我知道了</button>`,
    `</div>`,
    `</div>`,
    `</div>`,
  ].join("");

  return renderMuseumSectionShell(meta, bodyHtml, [
    "对话框开启后自动将背景节点设为不可交互状态，防止键盘焦点穿透到遮罩下方；关闭后精准恢复至原触发按钮。",
    "错误类消息提示默认不会自动消失，确保访客与站点管理员有充足时间阅读原因并执行重试动作。",
  ]);
}
