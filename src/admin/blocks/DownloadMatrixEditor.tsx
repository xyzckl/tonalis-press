import React from "react";
import type { DownloadMatrixBlock, DownloadPlatformItem } from "../../shared/types";
import { sanitizeUrl } from "../../shared/validation";
import { triggerHaptic } from "../../client/engine/haptics";
import { IconPickerPro } from "../components/IconPickerPro";
import { Md3Switch } from "../components/Md3Controls";
import {
  BlockValidationNotice,
  ItemOrderControls,
  MaterialSelect,
  TonePreviewStrip,
  ToneSelect,
  makeItemId,
  moveItem,
  type ExtendedBlockEditorProps,
} from "./TonePreviewStrip";

export function DownloadMatrixEditor({
  block,
  onChange,
}: ExtendedBlockEditorProps<DownloadMatrixBlock>) {
  const updateItem = (index: number, next: DownloadPlatformItem) => {
    const items = [...block.items];
    items[index] = next;
    onChange({ ...block, items });
  };

  const addPlatform = () => {
    const created: DownloadPlatformItem = {
      id: makeItemId("dl"),
      visible: true,
      platform: "新平台安装包",
      architecture: "通用版本",
      version: "v1.0.0",
      fileSize: "",
      checksum: "",
      href: "https://example.com/download",
      external: true,
      iconName: "download",
      recommended: false,
      note: "",
    };
    onChange({ ...block, items: [...block.items, created] });
  };

  const releaseHrefTrimmed = (block.releaseNotesHref ?? "").trim();
  const invalidReleaseHref =
    Boolean(releaseHrefTrimmed) && !sanitizeUrl(releaseHrefTrimmed, true);

  return (
    <div className="adm-block-ext">
      <div className="adm-field-grid adm-field-grid--2">
        <label className="adm-field">
          <span className="adm-label">分段副标题</span>
          <input
            className="adm-input"
            value={block.sectionSubtitle ?? ""}
            onChange={(e) => onChange({ ...block, sectionSubtitle: e.target.value })}
            placeholder="例如：请根据你的设备系统选择对应安装包"
          />
        </label>
        <div className="adm-field-grid adm-field-grid--2">
          <MaterialSelect
            value={block.material}
            onChange={(material) => onChange({ ...block, material })}
          />
          <ToneSelect
            value={block.tone}
            onChange={(tone) => onChange({ ...block, tone })}
            label="卡片配色"
          />
        </div>
      </div>

      <div className="adm-field-grid adm-field-grid--2">
        <label className="adm-field">
          <span className="adm-label">更新说明链接文字</span>
          <input
            className="adm-input"
            value={block.releaseNotesLabel ?? ""}
            onChange={(e) => onChange({ ...block, releaseNotesLabel: e.target.value })}
            placeholder="例如：查看完整更新说明"
          />
        </label>
        <label className="adm-field">
          <span className="adm-label">更新说明跳转地址</span>
          <input
            className="adm-input"
            value={block.releaseNotesHref ?? ""}
            onChange={(e) => onChange({ ...block, releaseNotesHref: e.target.value })}
            placeholder="例如：/changelog 或完整网址"
          />
        </label>
      </div>

      {invalidReleaseHref ? (
        <div className="adm-notice adm-notice--error">
          更新说明链接格式无效，请改为以 https://、http://、/ 或 # 开头的合法链接。
        </div>
      ) : null}

      <TonePreviewStrip
        tone={block.tone}
        material={block.material}
        title={block.sectionTitle?.trim() || "多平台下载中心外观预览"}
        subtitle={block.sectionSubtitle?.trim() || undefined}
        badge={`共 ${block.items.filter((i) => i.visible !== false).length} 个可下载平台`}
        ctaLabel="立即下载"
      />

      <BlockValidationNotice block={block} />

      <div className="adm-block-ext-header">
        <strong>下载平台列表（共 {block.items.length} 项）</strong>
        <button type="button" className="adm-icon-chip-btn" onClick={addPlatform}>
          + 添加下载平台
        </button>
      </div>

      {block.items.length === 0 ? (
        <div className="adm-notice">
          当前还没有平台安装包，点击上方「+ 添加下载平台」添加首个下载入口。
        </div>
      ) : null}

      <div className="adm-list">
        {block.items.map((item, idx) => {
          const hrefTrimmed = item.href.trim();
          const invalidHref = Boolean(hrefTrimmed) && !sanitizeUrl(hrefTrimmed, true);

          return (
            <div
              key={item.id}
              className="adm-block-ext-card"
              data-highlighted={item.recommended ? "true" : "false"}
              style={item.visible === false ? { opacity: 0.58 } : undefined}
            >
              <div className="adm-row adm-row--between">
                <div className="adm-row" style={{ gap: 8 }}>
                  <strong>
                    平台 {idx + 1}：{item.platform.trim() || "未命名平台"}
                  </strong>
                  {item.version.trim() ? (
                    <span className="adm-block-ext-badge">{item.version}</span>
                  ) : null}
                  {item.recommended ? (
                    <span className="adm-block-ext-badge">推荐下载</span>
                  ) : null}
                </div>
                <ItemOrderControls
                  index={idx}
                  total={block.items.length}
                  visible={item.visible !== false}
                  itemLabel={`第 ${idx + 1} 个下载平台`}
                  onToggleVisible={() =>
                    updateItem(idx, { ...item, visible: item.visible === false })
                  }
                  onMoveUp={() =>
                    onChange({ ...block, items: moveItem(block.items, idx, -1) })
                  }
                  onMoveDown={() =>
                    onChange({ ...block, items: moveItem(block.items, idx, 1) })
                  }
                  onRemove={() =>
                    onChange({
                      ...block,
                      items: block.items.filter((_, itemIdx) => itemIdx !== idx),
                    })
                  }
                />
              </div>

              <div className="adm-block-ext-grid adm-block-ext-grid--2">
                <label className="adm-field">
                  <span className="adm-label">系统或平台名称</span>
                  <input
                    className="adm-input"
                    value={item.platform}
                    onChange={(e) =>
                      updateItem(idx, { ...item, platform: e.target.value })
                    }
                    placeholder="例如：macOS、Windows、Linux"
                  />
                </label>
                <label className="adm-field">
                  <span className="adm-label">芯片架构或安装包类型</span>
                  <input
                    className="adm-input"
                    value={item.architecture ?? ""}
                    onChange={(e) =>
                      updateItem(idx, { ...item, architecture: e.target.value })
                    }
                    placeholder="例如：Apple Silicon、64 位安装版"
                  />
                </label>
              </div>

              <div className="adm-block-ext-grid adm-block-ext-grid--2">
                <label className="adm-field">
                  <span className="adm-label">版本号</span>
                  <input
                    className="adm-input"
                    value={item.version}
                    onChange={(e) =>
                      updateItem(idx, { ...item, version: e.target.value })
                    }
                    placeholder="例如：v2.4.0"
                  />
                </label>
                <label className="adm-field">
                  <span className="adm-label">安装包大小</span>
                  <input
                    className="adm-input"
                    value={item.fileSize ?? ""}
                    onChange={(e) =>
                      updateItem(idx, { ...item, fileSize: e.target.value })
                    }
                    placeholder="例如：38.6 MB"
                  />
                </label>
              </div>

              <div className="adm-row" style={{ gap: 8, alignItems: "flex-end" }}>
                <label className="adm-field" style={{ flex: "1 1 240px" }}>
                  <span className="adm-label">下载链接地址</span>
                  <input
                    className="adm-input"
                    value={item.href}
                    onChange={(e) => updateItem(idx, { ...item, href: e.target.value })}
                    placeholder="https://example.com/downloads/app.dmg"
                  />
                </label>
                <button
                  type="button"
                  className="adm-icon-chip-btn"
                  aria-pressed={Boolean(item.external)}
                  style={
                    item.external
                      ? {
                          backgroundColor: "var(--md-sys-color-secondary-container)",
                          color: "var(--md-sys-color-on-secondary-container)",
                          borderColor: "var(--md-sys-color-primary)",
                        }
                      : undefined
                  }
                  onClick={() => {
                    triggerHaptic("tap");
                    updateItem(idx, { ...item, external: !item.external });
                  }}
                >
                  {item.external ? "新窗口打开：开" : "新窗口打开：关"}
                </button>
              </div>

              {invalidHref ? (
                <div className="adm-notice adm-notice--error">
                  下载地址无效，请检查链接格式并确保以 https://、http:// 或 / 开头。
                </div>
              ) : null}

              <label className="adm-field">
                <span className="adm-label">文件校验码（访客可一键复制核验）</span>
                <input
                  className="adm-input tp-mono"
                  value={item.checksum ?? ""}
                  onChange={(e) =>
                    updateItem(idx, { ...item, checksum: e.target.value })
                  }
                  placeholder="粘贴 SHA-256 校验值（可选）"
                />
              </label>

              <label className="adm-field">
                <span className="adm-label">系统要求与安装说明</span>
                <input
                  className="adm-input"
                  value={item.note ?? ""}
                  onChange={(e) => updateItem(idx, { ...item, note: e.target.value })}
                  placeholder="例如：支持 Windows 10 及以上系统，内含自动更新"
                />
              </label>

              <Md3Switch
                checked={Boolean(item.recommended)}
                onChange={(recommended) => updateItem(idx, { ...item, recommended })}
                label="标记为推荐下载项"
                description="开启后会在卡片顶部突出显示推荐标记，方便访客优先选择"
              />

              <div className="adm-field">
                <span className="adm-label">平台图标</span>
                <IconPickerPro
                  compact
                  label={`第 ${idx + 1} 个下载平台图标`}
                  value={item.iconName}
                  onChange={(iconName) => updateItem(idx, { ...item, iconName })}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
