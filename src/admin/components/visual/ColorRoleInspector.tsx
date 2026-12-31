import React, { useMemo, useState } from "react";
import { contrastRatioHex, type Md3TokenMap } from "../../../shared/monet";
import {
  COLOR_ROLE_DOCS,
  ensureExtendedTokens,
  type ColorRoleCategory,
  type ColorRoleDoc,
} from "../../../shared/color/roles";

export interface ColorRoleInspectorProps {
  tokens: Md3TokenMap;
  isDark?: boolean;
  onCopyColor?: (hex: string, roleName: string) => void;
}

type RoleCategoryFilter = "all" | ColorRoleCategory;

const CATEGORY_TABS: ReadonlyArray<{ id: RoleCategoryFilter; label: string }> = [
  { id: "all", label: "全部颜色" },
  { id: "surface", label: "表面与文字" },
  { id: "brand", label: "品牌与层次" },
  { id: "status", label: "状态反馈" },
  { id: "border", label: "线条与边界" },
] as const;

export const ColorRoleInspector = React.memo(function ColorRoleInspector({
  tokens,
  isDark,
  onCopyColor,
}: ColorRoleInspectorProps) {
  const [category, setCategory] = useState<RoleCategoryFilter>("all");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const fullTokens = useMemo(
    () => ensureExtendedTokens(tokens, { isDark }),
    [tokens, isDark],
  );

  const visibleRoles = useMemo(
    () =>
      category === "all"
        ? COLOR_ROLE_DOCS
        : COLOR_ROLE_DOCS.filter((doc) => doc.category === category),
    [category],
  );

  const handleCopy = async (key: string, hex: string, roleName: string) => {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(hex);
      }
    } catch {
      // Clipboard API may be unavailable in restricted contexts; still surface feedback
    }
    setCopiedKey(key);
    onCopyColor?.(hex, roleName);
    window.setTimeout(() => {
      setCopiedKey((curr) => (curr === key ? null : curr));
    }, 1500);
  };

  const renderRoleCard = (doc: ColorRoleDoc) => {
    const primaryBg = fullTokens[doc.bgVar] ?? fullTokens["--md-sys-color-surface"] ?? "#f6f6fa";
    const primaryFg = fullTokens[doc.fgVar] ?? fullTokens["--md-sys-color-on-surface"] ?? "#1a1b20";
    const primaryRatio = contrastRatioHex(primaryFg, primaryBg);

    const containerBg = doc.containerBgVar ? fullTokens[doc.containerBgVar] : undefined;
    const containerFg = doc.containerFgVar ? fullTokens[doc.containerFgVar] : undefined;
    const containerRatio =
      containerBg && containerFg ? contrastRatioHex(containerFg, containerBg) : null;

    const isBorderRole = doc.category === "border";
    const isTextRole = doc.id === "on-surface" || doc.id === "on-surface-variant";
    const copyHex = isTextRole ? primaryFg : primaryBg;
    const copyId = `${doc.id}-main`;

    return (
      <article key={doc.id} className="adm-role-card">
        <div className="adm-role-header">
          <div>
            <div className="adm-role-name">{doc.name}</div>
            <span className="adm-audit-desc">{doc.categoryLabel}</span>
          </div>
          <button
            type="button"
            className="adm-role-copy-btn tp-mono"
            onClick={() => void handleCopy(copyId, copyHex, doc.name)}
            title="点击复制当前颜色值"
          >
            {copiedKey === copyId ? "已复制" : copyHex.toUpperCase()}
          </button>
        </div>

        <div className="adm-role-preview-stack">
          {isBorderRole && containerBg && containerFg ? (
            <div
              className="adm-role-pair"
              style={{
                backgroundColor: containerBg,
                color: fullTokens["--md-sys-color-on-surface"],
                border: `2px solid ${containerFg}`,
              }}
            >
              <span>边框线条示例</span>
              <span className="tp-mono">
                {containerRatio !== null ? `${containerRatio.toFixed(1)}:1` : ""}
              </span>
            </div>
          ) : (
            <div
              className="adm-role-pair"
              style={{
                backgroundColor: primaryBg,
                color: primaryFg,
              }}
            >
              <span>{isTextRole ? "文字与底面配对示例" : "主色与前景配对"}</span>
              <span className="tp-mono">{primaryRatio.toFixed(1)}:1</span>
            </div>
          )}

          {!isBorderRole && containerBg && containerFg && containerRatio !== null ? (
            <div
              className="adm-role-pair"
              style={{
                backgroundColor: containerBg,
                color: containerFg,
              }}
            >
              <span>柔和容器与文字配对</span>
              <span className="tp-mono">{containerRatio.toFixed(1)}:1</span>
            </div>
          ) : null}
        </div>

        <div className="adm-role-meta">
          <p className="adm-role-usage">{doc.usage}</p>
          <p className="adm-role-rule">搭配建议：{doc.pairingRule}</p>
        </div>
      </article>
    );
  };

  return (
    <section
      style={{ display: "flex", flexDirection: "column", gap: 12 }}
      aria-label="语义色彩角色总览"
    >
      <div className="adm-role-toolbar">
        <div>
          <strong>
            {isDark === undefined
              ? "全站色彩角色与搭配说明"
              : isDark
                ? "深色外观 · 全站色彩角色与搭配说明"
                : "浅色外观 · 全站色彩角色与搭配说明"}
          </strong>
          <div className="adm-audit-desc">
            包含基础表面、品牌层次、随主题自动调和的状态提示色与交互边框，点击色值即可复制。
          </div>
        </div>

        <div className="adm-row" style={{ gap: 6 }} role="tablist" aria-label="按用途筛选色彩">
          {CATEGORY_TABS.map((tab) => {
            const active = category === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                className="adm-icon-chip-btn"
                style={
                  active
                    ? {
                        backgroundColor: "var(--md-sys-color-primary-container)",
                        color: "var(--md-sys-color-on-primary-container)",
                        borderColor: "var(--md-sys-color-primary)",
                      }
                    : undefined
                }
                onClick={() => setCategory(tab.id)}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="adm-role-grid">
        {visibleRoles.map((doc) => renderRoleCard(doc))}
      </div>
    </section>
  );
});
