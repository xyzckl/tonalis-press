/**
 * Tonalis Press — Museum Section 5: Forms, Multi-Select, Checkboxes, Radios & Date Picker
 * Connects directly to mountFormControls (mountFieldValidation, mountMultiSelects,
 * mountCheckboxGroups, mountRadioGroups, mountDatePickers).
 */
import { renderIconSvg } from "../icons";
import { getMuseumSectionMeta, renderMuseumSectionShell } from "./catalog";

export function renderFormsSectionHtml(): string {
  const meta = getMuseumSectionMeta("museum-forms");

  const bodyHtml = [
    `<div class="tp-museum-grid tp-museum-grid--2">`,

    // 1. Live validated single-line inputs, search bar, select & textarea
    `<div class="tp-card tp-tone--surface tp-museum-card">`,
    `<div class="tp-museum-card-head">`,
    `<h3 class="tp-card-title">输入框、文本域与站内搜索</h3>`,
    `<span class="tp-chip tp-chip--secondary">实时字数与格式校验</span>`,
    `</div>`,
    `<p class="tp-card-desc">试着输入空格或特殊符号查看错误提示，或输入合法路径查看通过反馈；报错与通过同时显示图标与文字说明。</p>`,
    `<div class="tp-form-stack">`,

    // Slug input with live validation & char counter
    `<div class="tp-field" data-field-validate data-validate-rule="slug" data-max-length="36" data-success-message="访问路径格式规范，可以直接保存。">`,
    `<div class="tp-field-label-row">`,
    `<label class="tp-field-label" for="tp-demo-slug-input">页面访问路径</label>`,
    `<span class="tp-field-counter tp-mono" data-field-counter>12 / 36 字</span>`,
    `</div>`,
    `<input id="tp-demo-slug-input" class="tp-input" type="text" value="design-guide" maxlength="36" required placeholder="例如：about-me" autocomplete="off" />`,
    `<div class="tp-field-feedback">`,
    `<span class="tp-field-icon tp-field-icon--error" aria-hidden="true">${renderIconSvg("error", 15)}</span>`,
    `<span class="tp-field-icon tp-field-icon--success" aria-hidden="true">${renderIconSvg("check_circle", 15)}</span>`,
    `<span class="tp-field-message" data-field-message aria-live="polite">仅使用小写字母、数字和短横线，例如 about-me</span>`,
    `</div>`,
    `</div>`,

    // Site public URL input
    `<div class="tp-field" data-field-validate data-validate-rule="url" data-success-message="网站公开地址格式有效。">`,
    `<div class="tp-field-label-row">`,
    `<label class="tp-field-label" for="tp-demo-url-input">网站公开地址</label>`,
    `</div>`,
    `<input id="tp-demo-url-input" class="tp-input" type="url" value="https://example.org" placeholder="https://example.org" autocomplete="off" />`,
    `<div class="tp-field-feedback">`,
    `<span class="tp-field-icon tp-field-icon--error" aria-hidden="true">${renderIconSvg("error", 15)}</span>`,
    `<span class="tp-field-icon tp-field-icon--success" aria-hidden="true">${renderIconSvg("check_circle", 15)}</span>`,
    `<span class="tp-field-message" data-field-message aria-live="polite">用于生成页面规范链接与分享卡片预览</span>`,
    `</div>`,
    `</div>`,

    // Multi-line textarea with counter
    `<div class="tp-field" data-field-validate data-max-length="140" data-success-message="摘要长度适中，在手机与桌面端都能完整显示。">`,
    `<div class="tp-field-label-row">`,
    `<label class="tp-field-label" for="tp-demo-textarea">页面简介摘要</label>`,
    `<span class="tp-field-counter tp-mono" data-field-counter>31 / 140 字</span>`,
    `</div>`,
    `<textarea id="tp-demo-textarea" class="tp-textarea" rows="3" maxlength="140" placeholder="用一两句话说明页面核心内容…">记录站点主题配色、页面版式与交互控件的设计参考，帮助快速核对视觉细节。</textarea>`,
    `<div class="tp-field-feedback">`,
    `<span class="tp-field-icon tp-field-icon--error" aria-hidden="true">${renderIconSvg("error", 15)}</span>`,
    `<span class="tp-field-icon tp-field-icon--success" aria-hidden="true">${renderIconSvg("check_circle", 15)}</span>`,
    `<span class="tp-field-message" data-field-message aria-live="polite">建议控制在 140 字以内，便于分享卡片展示</span>`,
    `</div>`,
    `</div>`,

    // Site search box + Native Select side by side
    `<div class="tp-form-inline-grid">`,
    `<div class="tp-field">`,
    `<label class="tp-field-label" for="tp-demo-search">站内搜索框</label>`,
    `<div class="tp-search-box">`,
    `<span class="tp-search-box-icon" aria-hidden="true">${renderIconSvg("search", 17)}</span>`,
    `<input id="tp-demo-search" class="tp-search-box-input" type="search" placeholder="输入文章标题或标签…" />`,
    `</div>`,
    `</div>`,

    `<div class="tp-field">`,
    `<label class="tp-field-label" for="tp-demo-select">下拉选择</label>`,
    `<div class="tp-select-wrap">`,
    `<select id="tp-demo-select" class="tp-select">`,
    `<option value="standard" selected>标准阅读间距</option>`,
    `<option value="compact">紧凑信息密度</option>`,
    `<option value="relaxed">宽松沉浸阅读</option>`,
    `</select>`,
    `<span class="tp-select-chevron" aria-hidden="true">${renderIconSvg("chevron_down", 16)}</span>`,
    `</div>`,
    `</div>`,
    `</div>`,

    `</div>`,
    `</div>`,

    // 2. Multi-Select Tag Picker + Checkboxes + Radios
    `<div class="tp-card tp-tone--surface tp-museum-card">`,
    `<div class="tp-museum-card-head">`,
    `<h3 class="tp-card-title">多选标签、复选组与单选组</h3>`,
    `<span class="tp-chip tp-chip--secondary">支持键盘筛选与半选</span>`,
    `</div>`,
    `<div class="tp-form-stack">`,

    // Multi-Select Tag Picker
    `<div class="tp-field">`,
    `<div class="tp-field-label-row">`,
    `<label class="tp-field-label" for="tp-demo-ms-input">多选标签选择器</label>`,
    `<span class="tp-field-counter" data-ms-count aria-live="polite">已选 2 项</span>`,
    `</div>`,
    `<div class="tp-multi-select" data-multi-select>`,
    `<div class="tp-ms-control">`,
    `<div class="tp-ms-chips" data-ms-chips></div>`,
    `<input id="tp-demo-ms-input" class="tp-ms-input" type="text" data-ms-input placeholder="输入关键词筛选或按退格移除…" autocomplete="off" />`,
    `</div>`,
    `<input type="hidden" data-ms-value value="design,accessibility" />`,
    `<div class="tp-ms-listbox" data-ms-listbox role="listbox" aria-label="可选内容标签" hidden>`,
    `<div class="tp-ms-option" data-ms-option="design" data-value="design" data-label="界面设计" aria-selected="true">${renderIconSvg("check", 14)}<span>界面设计</span></div>`,
    `<div class="tp-ms-option" data-ms-option="accessibility" data-value="accessibility" data-label="阅读清晰度" aria-selected="true">${renderIconSvg("check", 14)}<span>阅读清晰度</span></div>`,
    `<div class="tp-ms-option" data-ms-option="motion" data-value="motion" data-label="交互动画" aria-selected="false">${renderIconSvg("check", 14)}<span>交互动画</span></div>`,
    `<div class="tp-ms-option" data-ms-option="layout" data-value="layout" data-label="多栏排版" aria-selected="false">${renderIconSvg("check", 14)}<span>多栏排版</span></div>`,
    `<div class="tp-ms-option" data-ms-option="backup" data-value="backup" data-label="备份归档" aria-selected="false">${renderIconSvg("check", 14)}<span>备份归档</span></div>`,
    `<p class="tp-ms-empty" data-ms-empty hidden>没有找到匹配的标签，请更换关键词。</p>`,
    `</div>`,
    `</div>`,
    `</div>`,

    // Checkbox group with indeterminate master
    `<fieldset class="tp-fieldset" data-checkbox-group>`,
    `<legend class="tp-field-label">复选框组与全选半选状态</legend>`,
    `<div class="tp-check-head">`,
    `<label class="tp-check-row tp-check-row--master"><input type="checkbox" class="tp-checkbox" data-checkbox-master /><span>全选发布前检查项</span></label>`,
    `<span class="tp-live-readout" data-checkbox-summary aria-live="polite">已选 2 / 4 项</span>`,
    `</div>`,
    `<div class="tp-check-list">`,
    `<label class="tp-check-row"><input type="checkbox" class="tp-checkbox" data-checkbox-item checked /><span>已补充页面摘要与封面说明</span></label>`,
    `<label class="tp-check-row"><input type="checkbox" class="tp-checkbox" data-checkbox-item checked /><span>已核对浅色与深色模式清晰度</span></label>`,
    `<label class="tp-check-row"><input type="checkbox" class="tp-checkbox" data-checkbox-item /><span>已推送至站内搜索索引</span></label>`,
    `<label class="tp-check-row tp-check-row--disabled"><input type="checkbox" class="tp-checkbox" data-checkbox-item disabled /><span>归档锁定期暂不可修改</span></label>`,
    `</div>`,
    `</fieldset>`,

    // Radio group with keyboard arrow navigation
    `<div class="tp-fieldset" data-radio-group role="radiogroup" aria-label="文章可见范围">`,
    `<div class="tp-radio-head">`,
    `<span class="tp-field-label">单选按钮组（支持方向键切换）</span>`,
    `<span class="tp-live-readout" data-radio-status aria-live="polite">当前已选：公开可见</span>`,
    `</div>`,
    `<div class="tp-radio-list">`,
    `<button type="button" class="tp-radio-option" role="radio" aria-checked="true" data-selected="true" data-value="public" data-radio-label="公开可见"><span class="tp-radio-dot" aria-hidden="true"></span><span class="tp-radio-copy"><strong>公开可见</strong><span>所有访客均可直接阅读该页面</span></span></button>`,
    `<button type="button" class="tp-radio-option" role="radio" aria-checked="false" data-selected="false" data-value="password" data-radio-label="密码访问"><span class="tp-radio-dot" aria-hidden="true"></span><span class="tp-radio-copy"><strong>密码访问</strong><span>需输入指定口令才能解锁正文</span></span></button>`,
    `<button type="button" class="tp-radio-option" role="radio" aria-checked="false" data-selected="false" data-value="draft" data-radio-label="仅管理员草稿"><span class="tp-radio-dot" aria-hidden="true"></span><span class="tp-radio-copy"><strong>仅管理员草稿</strong><span>暂不在前台菜单与索引中展示</span></span></button>`,
    `</div>`,
    `</div>`,

    `</div>`,
    `</div>`,

    // 3. Interactive Date Picker (full width card for spacious calendar + keyboard instructions)
    `<div class="tp-card tp-tone--surface tp-museum-card tp-museum-card--full">`,
    `<div class="tp-museum-card-head">`,
    `<h3 class="tp-card-title">日期选择器</h3>`,
    `<span class="tp-chip tp-chip--secondary">支持月份切换、今天快捷键与方向键选择</span>`,
    `</div>`,
    `<div class="tp-dp-demo-layout" data-date-picker data-dp-inline="true" data-initial-date="2026-05-18">`,
    `<div class="tp-dp-sidebar">`,
    `<div class="tp-field">`,
    `<label class="tp-field-label" for="tp-demo-date-input">计划发布日期</label>`,
    `<div class="tp-dp-input-row">`,
    `<span class="tp-dp-input-icon" aria-hidden="true">${renderIconSvg("calendar", 17)}</span>`,
    `<input id="tp-demo-date-input" class="tp-input tp-input--with-icon tp-mono" type="text" data-dp-input value="2026-05-18" placeholder="YYYY-MM-DD" autocomplete="off" />`,
    `</div>`,
    `</div>`,
    `<p class="tp-live-readout tp-mono" data-dp-status aria-live="polite">已选择日期：2026-05-18</p>`,
    `<ul class="tp-dp-tips">`,
    `<li>点击日历顶部左右箭头切换月份，点击底部“今天”快速回到当日</li>`,
    `<li>键盘聚焦到日期格后，可用上下左右方向键移动日期并按回车选中</li>`,
    `</ul>`,
    `</div>`,
    `<div class="tp-dp-panel" data-dp-panel></div>`,
    `</div>`,
    `</div>`,

    `</div>`,
  ].join("");

  return renderMuseumSectionShell(meta, bodyHtml, [
    "移动端输入框默认使用不低于 16 像素的字号与 44 像素以上高度，避免触屏点击时触发页面意外缩放。",
    "所有校验错误和成功状态均通过图标、颜色和清晰文字同时表达，不依赖单一颜色传递含义。",
  ]);
}
