/**
 * Tonalis Press — Museum Section 8: Interactive Global State Switcher & Horizontal 8-State Matrix
 * Displays all 8 interaction/validation states simultaneously across buttons, inputs,
 * filter chips, navigation tabs, and surface cards using pure Monet CSS variables.
 */
import { UI_STATE_LABELS, UI_STATE_ORDER } from "../color/state-matrix";
import { renderIconSvg } from "../icons";
import type { UiComponentState } from "../types";
import { escapeHtml } from "../validation";
import { getMuseumSectionMeta, renderMuseumSectionShell } from "./catalog";

interface MatrixRowSpec {
  readonly id: string;
  readonly label: string;
  readonly desc: string;
  readonly renderCell: (state: UiComponentState) => string;
}

function renderButtonSpecimen(
  variantClass: string,
  state: UiComponentState,
  defaultLabel: string,
): string {
  const iconHtml =
    state === "error"
      ? renderIconSvg("error", 13)
      : state === "success"
        ? renderIconSvg("check_circle", 13)
        : state === "selected"
          ? renderIconSvg("check", 13)
          : "";

  const label =
    state === "selected"
      ? "已启用"
      : state === "disabled"
        ? "不可用"
        : state === "error"
          ? "操作失败"
          : state === "success"
            ? "已完成"
            : defaultLabel;

  return `<span class="tp-hstate-widget tp-hstate-btn ${variantClass}" data-sim-state="${state}">${iconHtml}<span>${escapeHtml(label)}</span></span>`;
}

const HORIZONTAL_MATRIX_ROWS: readonly MatrixRowSpec[] = [
  {
    id: "btn-filled",
    label: "主操作按钮",
    desc: "保存、发布等核心动作",
    renderCell: (state) => renderButtonSpecimen("tp-hstate-btn--filled", state, "保存更改"),
  },
  {
    id: "btn-tonal",
    label: "次操作按钮",
    desc: "预览、复制等辅助动作",
    renderCell: (state) => renderButtonSpecimen("tp-hstate-btn--tonal", state, "预览效果"),
  },
  {
    id: "btn-outlined",
    label: "描边按钮",
    desc: "取消、重置等轻量操作",
    renderCell: (state) => renderButtonSpecimen("tp-hstate-btn--outlined", state, "重置默认"),
  },
  {
    id: "btn-text",
    label: "文字按钮",
    desc: "次级跳转或弹窗内动作",
    renderCell: (state) => renderButtonSpecimen("tp-hstate-btn--text", state, "查看详情"),
  },
  {
    id: "btn-destructive",
    label: "危险操作按钮",
    desc: "删除、清空等高风险动作",
    renderCell: (state) =>
      renderButtonSpecimen(
        "tp-hstate-btn--destructive",
        state,
        state === "default" ? "确认删除" : "删除条目",
      ),
  },
  {
    id: "text-input",
    label: "文本输入框",
    desc: "网址、标题与表单输入",
    renderCell: (state) => {
      const valueText: Record<UiComponentState, string> = {
        default: "输入访问路径…",
        hover: "输入访问路径…",
        focus: "about-me|",
        pressed: "about-me",
        selected: "已匹配推荐项",
        disabled: "锁定只读",
        error: "包含非法空格",
        success: "about-me",
      };
      const helperHtml =
        state === "error"
          ? `<span class="tp-hstate-note tp-hstate-note--error">${renderIconSvg("error", 12)}<span>格式有误</span></span>`
          : state === "success"
            ? `<span class="tp-hstate-note tp-hstate-note--success">${renderIconSvg("check_circle", 12)}<span>校验通过</span></span>`
            : "";
      return [
        `<div class="tp-hstate-input-wrap">`,
        `<span class="tp-hstate-widget tp-hstate-input" data-sim-state="${state}">${escapeHtml(valueText[state])}</span>`,
        helperHtml,
        `</div>`,
      ].join("");
    },
  },
  {
    id: "filter-chip",
    label: "筛选标签",
    desc: "分类切换与条件过滤",
    renderCell: (state) => {
      const iconHtml =
        state === "selected"
          ? renderIconSvg("check", 13)
          : state === "error"
            ? renderIconSvg("error", 13)
            : state === "success"
              ? renderIconSvg("check_circle", 13)
              : "";
      const textMap: Record<UiComponentState, string> = {
        default: "全部文章",
        hover: "全部文章",
        focus: "全部文章",
        pressed: "全部文章",
        selected: "已选文章",
        disabled: "暂无条目",
        error: "有 2 项异常",
        success: "全部正常",
      };
      return `<span class="tp-hstate-widget tp-hstate-chip" data-sim-state="${state}">${iconHtml}<span>${escapeHtml(textMap[state])}</span></span>`;
    },
  },
  {
    id: "nav-tab",
    label: "导航选项卡",
    desc: "并列视图切换标签",
    renderCell: (state) => {
      const iconHtml =
        state === "error"
          ? renderIconSvg("error", 13)
          : state === "success"
            ? renderIconSvg("check_circle", 13)
            : "";
      const textMap: Record<UiComponentState, string> = {
        default: "外观配色",
        hover: "外观配色",
        focus: "外观配色",
        pressed: "外观配色",
        selected: "外观配色",
        disabled: "未开启",
        error: "配置有误",
        success: "已就绪",
      };
      return `<span class="tp-hstate-widget tp-hstate-tab" data-sim-state="${state}">${iconHtml}<span>${escapeHtml(textMap[state])}</span></span>`;
    },
  },
  {
    id: "surface-card",
    label: "表面卡片",
    desc: "信息承载与可点击入口",
    renderCell: (state) => {
      const badgeHtml =
        state === "selected"
          ? `<span class="tp-hstate-card-tag tp-hstate-card-tag--primary">${renderIconSvg("check", 11)}<span>已选</span></span>`
          : state === "error"
            ? `<span class="tp-hstate-card-tag tp-hstate-card-tag--error">${renderIconSvg("error", 11)}<span>异常</span></span>`
            : state === "success"
              ? `<span class="tp-hstate-card-tag tp-hstate-card-tag--success">${renderIconSvg("check_circle", 11)}<span>正常</span></span>`
              : "";
      const subtitleMap: Record<UiComponentState, string> = {
        default: "常规摘要说明",
        hover: "悬停边框加亮",
        focus: "键盘焦点外环",
        pressed: "按压轻微收敛",
        selected: "当前高亮容器",
        disabled: "暂不可交互",
        error: "请检查缺失项",
        success: "同步已完成",
      };
      return [
        `<div class="tp-hstate-widget tp-hstate-card" data-sim-state="${state}">`,
        `<div class="tp-hstate-card-top"><strong>示例卡片</strong>${badgeHtml}</div>`,
        `<span class="tp-hstate-card-sub">${escapeHtml(subtitleMap[state])}</span>`,
        `</div>`,
      ].join("");
    },
  },
] as const;

export function renderHorizontalStateMatrixSectionHtml(): string {
  const meta = getMuseumSectionMeta("museum-state-matrix");

  const stateSwitcherButtons = UI_STATE_ORDER.map(
    (stateId, idx) =>
      `<button type="button" class="tp-feed-filter-chip tp-press-morph" data-explorer-state="${stateId}" data-wb-state-btn="${stateId}" data-active="${idx === 0 ? "true" : "false"}" aria-pressed="${idx === 0 ? "true" : "false"}">${escapeHtml(UI_STATE_LABELS[stateId])}</button>`,
  ).join("");

  const tableHeaderCells = UI_STATE_ORDER.map(
    (stateId) =>
      `<th scope="col" class="tp-hstate-col-head">${escapeHtml(UI_STATE_LABELS[stateId])}</th>`,
  ).join("");

  const tableRowsHtml = HORIZONTAL_MATRIX_ROWS.map((row) => {
    const cells = UI_STATE_ORDER.map(
      (stateId) =>
        `<td class="tp-hstate-cell" data-col-state="${stateId}">${row.renderCell(stateId)}</td>`,
    ).join("");
    return [
      `<tr>`,
      `<th scope="row" class="tp-hstate-row-head"><strong class="tp-hstate-row-title">${escapeHtml(row.label)}</strong><span class="tp-hstate-row-desc">${escapeHtml(row.desc)}</span></th>`,
      cells,
      `</tr>`,
    ].join("");
  }).join("");

  const bodyHtml = [
    `<div class="tp-state-matrix-stack">`,

    // Part 1: Interactive Global State Preview Switcher + Live Specimen Bar
    `<div class="tp-workbench tp-state-switcher-card tp-card tp-tone--surface" data-design-workbench data-wb-state="default">`,
    `<div class="tp-state-switcher-top">`,
    `<div class="tp-state-switcher-info">`,
    `<h3 class="tp-card-title">全局交互状态即时切换</h3>`,
    `<p class="tp-card-desc">点选下方任意状态标签，同步观察按钮、输入框、筛选标签、选项卡与卡片的即时外观变化。</p>`,
    `</div>`,
    `<span class="tp-chip tp-chip--primary" data-explorer-state-readout data-wb-state-readout aria-live="polite">默认状态</span>`,
    `</div>`,
    `<div class="tp-wb-chip-group" role="group" aria-label="交互状态切换">${stateSwitcherButtons}</div>`,
    `<div class="tp-live-state-stage">`,
    `<div class="tp-live-state-group">`,
    `<span class="tp-live-state-label">按钮组</span>`,
    `<div class="tp-wb-row">`,
    `<button type="button" class="tp-btn tp-btn--filled tp-btn--sm tp-wb-sim-btn">主操作</button>`,
    `<button type="button" class="tp-btn tp-btn--tonal tp-btn--sm tp-wb-sim-btn">次操作</button>`,
    `<button type="button" class="tp-btn tp-btn--outlined tp-btn--sm tp-wb-sim-btn">描边</button>`,
    `<button type="button" class="tp-btn tp-btn--text tp-btn--sm tp-wb-sim-btn">文字</button>`,
    `<button type="button" class="tp-btn tp-btn--destructive tp-btn--sm tp-wb-sim-btn">危险操作</button>`,
    `</div>`,
    `</div>`,
    `<div class="tp-live-state-group">`,
    `<span class="tp-live-state-label">输入框</span>`,
    `<div class="tp-wb-field">`,
    `<input class="tp-wb-input" type="text" value="tonalis-press" aria-label="交互状态同步预览输入框" />`,
    `<span class="tp-wb-helper tp-wb-helper--with-icon"><span class="tp-wb-state-icon tp-wb-state-icon--error" aria-hidden="true">${renderIconSvg("error", 14)}</span><span class="tp-wb-state-icon tp-wb-state-icon--success" aria-hidden="true">${renderIconSvg("check_circle", 14)}</span><span>切换上方状态以核对边框、外圈高亮与提示文字</span></span>`,
    `</div>`,
    `</div>`,
    `<div class="tp-live-state-group">`,
    `<span class="tp-live-state-label">筛选标签与选项卡</span>`,
    `<div class="tp-wb-row">`,
    `<span class="tp-feed-filter-chip tp-wb-sim-selectable">筛选标签</span>`,
    `<span class="tp-hstate-inline-tab tp-wb-sim-selectable">导航选项卡</span>`,
    `</div>`,
    `</div>`,
    `<div class="tp-live-state-group" data-wb-panel="tones">`,
    `<span class="tp-live-state-label">表面卡片</span>`,
    `<div class="tp-live-state-mini-card tp-wb-sim-selectable">`,
    `<strong>内容入口卡片</strong>`,
    `<span>同步响应悬停、键盘聚焦、选中、错误与成功反馈</span>`,
    `</div>`,
    `</div>`,
    `</div>`,
    `</div>`,

    // Part 2: Full Horizontal Side-by-Side 8-State Comparison Table
    `<div class="tp-card tp-tone--surface tp-museum-card">`,
    `<div class="tp-museum-card-head">`,
    `<h3 class="tp-card-title">八种状态并排对照表</h3>`,
    `<span class="tp-chip tp-chip--secondary">横向一眼核对全部差异</span>`,
    `</div>`,
    `<p class="tp-card-desc">无需来回点击，在同一行内并排比较九类核心控件从默认到成功状态的全部视觉层级；窄屏设备可左右平滑滚动表格。</p>`,
    `<div class="tp-hstate-wrap" role="region" aria-label="控件八种交互状态横向对照表" tabindex="0">`,
    `<table class="tp-hstate-table">`,
    `<thead>`,
    `<tr>`,
    `<th scope="col" class="tp-hstate-col-head tp-hstate-row-head">控件类型</th>`,
    tableHeaderCells,
    `</tr>`,
    `</thead>`,
    `<tbody>${tableRowsHtml}</tbody>`,
    `</table>`,
    `</div>`,
    `</div>`,

    `</div>`,
  ].join("");

  return renderMuseumSectionShell(meta, bodyHtml, [
    "悬停、键盘聚焦与按下态分别叠加 8%、10% 与 12% 透明度的前景色状态层，确保在任意浅色或深色主题下反馈一致。",
    "错误与成功状态不仅变更边框与底色，还强制附带语义图标与清晰中文提示，避免仅靠颜色区分状态。",
  ]);
}
