import React, { useEffect, useId, useMemo, useState } from "react";
import { getBlockCatalogMeta } from "../../shared/blocks";
import {
  TEMPLATE_CATEGORIES,
  type ExtendedStarterTemplate,
  type StarterTemplate,
  type TemplateCategory,
} from "../../shared/templates";
import type { BlockType, ContainerTone, PageBlock } from "../../shared/types";
import { validateSlug } from "../../shared/validation";
import { triggerHaptic } from "../../client/engine/haptics";
import { MaterialIcon } from "./Md3Controls";

export interface TemplateGalleryCreatePayload {
  templateId: string;
  template: ExtendedStarterTemplate;
  title: string;
  slug: string;
  pageType: "page" | "post";
}

export interface TemplateGalleryModalProps {
  open: boolean;
  templates: readonly (StarterTemplate | ExtendedStarterTemplate)[];
  initialTitle?: string;
  initialSlug?: string;
  onClose: () => void;
  onCreate: (payload: TemplateGalleryCreatePayload) => void | Promise<void>;
}

type CategoryFilter = "全部" | TemplateCategory;

const FILTER_OPTIONS: readonly CategoryFilter[] = ["全部", ...TEMPLATE_CATEGORIES] as const;

const SUGGESTED_SLUGS: Record<string, string> = {
  "portal-home": "portal-overview",
  "portfolio-home": "portfolio",
  "tools-hub": "tools",
  "project-release": "release-v3",
  "long-article": "guide",
  blank: "new-page",
};

function isExtendedTemplate(
  tpl: StarterTemplate | ExtendedStarterTemplate,
): tpl is ExtendedStarterTemplate {
  return (
    "category" in tpl &&
    "estimatedMinutes" in tpl &&
    Array.isArray(tpl.highlightBlocks) &&
    Array.isArray(tpl.previewSummaryPoints)
  );
}

function inferCategory(tpl: StarterTemplate): TemplateCategory {
  if (tpl.id.includes("portfolio")) return "个人作品集";
  if (tpl.id.includes("tool")) return "开发者工具";
  if (tpl.id.includes("release") || tpl.id.includes("product")) return "产品发布";
  if (tpl.id.includes("article") || tpl.id.includes("doc")) return "文档与文章";
  return "综合门户";
}

function normalizeTemplate(tpl: StarterTemplate | ExtendedStarterTemplate): ExtendedStarterTemplate {
  if (isExtendedTemplate(tpl)) {
    return tpl;
  }
  const blockLabels = Array.from(
    new Set(
      tpl.blocks.map((b) => getBlockCatalogMeta(b.type)?.label ?? "内容区块"),
    ),
  );
  return {
    ...tpl,
    category: inferCategory(tpl),
    estimatedMinutes: Math.max(2, Math.min(15, tpl.blocks.length * 2)),
    highlightBlocks: blockLabels,
    previewAccentTone: tpl.pageType === "home" ? "primary" : tpl.pageType === "post" ? "secondary" : "tertiary",
    previewSummaryPoints: [
      tpl.description || "预置规范内容区块，创建后可直接替换文案与图片",
    ],
  };
}

function getToneAccentVars(tone: ContainerTone): { bg: string; fg: string; soft: string } {
  switch (tone) {
    case "primary":
      return {
        bg: "var(--md-sys-color-primary-container)",
        fg: "var(--md-sys-color-on-primary-container)",
        soft: "rgba(var(--md-sys-color-primary-rgb), 0.24)",
      };
    case "tertiary":
      return {
        bg: "var(--md-sys-color-tertiary-container)",
        fg: "var(--md-sys-color-on-tertiary-container)",
        soft: "rgba(var(--md-sys-color-tertiary-rgb), 0.24)",
      };
    case "secondary":
      return {
        bg: "var(--md-sys-color-secondary-container)",
        fg: "var(--md-sys-color-on-secondary-container)",
        soft: "rgba(var(--md-sys-color-secondary-rgb), 0.24)",
      };
    case "error":
      return {
        bg: "var(--md-sys-color-error-container)",
        fg: "var(--md-sys-color-on-error-container)",
        soft: "rgba(var(--md-sys-color-error-rgb), 0.24)",
      };
    default:
      return {
        bg: "var(--md-sys-color-surface-container-highest)",
        fg: "var(--md-sys-color-on-surface)",
        soft: "rgba(var(--md-sys-color-outline-rgb), 0.24)",
      };
  }
}

function getPlainChineseSlugValidation(rawSlug: string): {
  valid: boolean;
  normalized: string;
  message: string;
} {
  const trimmed = rawSlug.trim();
  if (!trimmed) {
    return {
      valid: false,
      normalized: "",
      message: "请填写访问路径，例如 about、portfolio 或 guides/start。",
    };
  }

  const check = validateSlug(trimmed);
  if (check.valid) {
    return {
      valid: true,
      normalized: check.normalized,
      message: `页面发布后将通过 /${check.normalized} 访问。`,
    };
  }

  const reason = check.reason ?? "";
  if (reason.includes("120")) {
    return {
      valid: false,
      normalized: check.normalized,
      message: "访问路径不能超过 120 个字符，请适当精简后再试。",
    };
  }
  if (reason.includes("reserved") || reason.includes("Sitemap")) {
    return {
      valid: false,
      normalized: check.normalized,
      message: "该路径属于系统内置保留地址，请更换为其他名称，例如 my-page。",
    };
  }
  return {
    valid: false,
    normalized: check.normalized,
    message: "访问路径仅支持小写英文字母、数字、短横线与单斜杠，例如 product-v2。",
  };
}

function renderWireframeBlockRow(block: PageBlock, index: number, accentTone: ContainerTone): React.ReactNode {
  const label = getBlockCatalogMeta(block.type)?.label ?? "内容区块";
  const accent = getToneAccentVars(accentTone);
  const key = `${block.id || block.type}-${index}`;

  const renderInner = (type: BlockType): React.ReactNode => {
    switch (type) {
      case "hero":
        return (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "7px 8px",
              borderRadius: 10,
              backgroundColor: accent.bg,
              color: accent.fg,
            }}
          >
            <span
              style={{
                width: 22,
                height: 22,
                borderRadius: 7,
                backgroundColor: "rgba(var(--md-sys-color-surface-rgb), 0.65)",
                flexShrink: 0,
              }}
            />
            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
              <span style={{ height: 6, width: "68%", borderRadius: 99, backgroundColor: "currentColor", opacity: 0.78 }} />
              <span style={{ height: 4, width: "48%", borderRadius: 99, backgroundColor: "currentColor", opacity: 0.42 }} />
            </div>
            <span style={{ width: 24, height: 10, borderRadius: 99, backgroundColor: "currentColor", opacity: 0.65, flexShrink: 0 }} />
          </div>
        );

      case "metrics_grid":
        return (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 4 }}>
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                style={{
                  padding: "5px 4px",
                  borderRadius: 7,
                  backgroundColor:
                    idx === 0
                      ? "var(--md-sys-color-primary-container)"
                      : "var(--md-sys-color-surface-container)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 3,
                }}
              >
                <span
                  style={{
                    height: 6,
                    width: "65%",
                    borderRadius: 99,
                    backgroundColor:
                      idx === 0
                        ? "var(--md-sys-color-on-primary-container)"
                        : "var(--md-sys-color-on-surface)",
                    opacity: 0.72,
                  }}
                />
                <span
                  style={{
                    height: 3,
                    width: "85%",
                    borderRadius: 99,
                    backgroundColor: "var(--md-sys-color-on-surface-variant)",
                    opacity: 0.36,
                  }}
                />
              </div>
            ))}
          </div>
        );

      case "bento_grid":
        return (
          <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 4 }}>
            <div
              style={{
                height: 22,
                borderRadius: 8,
                padding: 5,
                backgroundColor: "var(--md-sys-color-primary-container)",
                display: "flex",
                alignItems: "flex-end",
              }}
            >
              <span
                style={{
                  height: 4,
                  width: "56%",
                  borderRadius: 99,
                  backgroundColor: "var(--md-sys-color-on-primary-container)",
                  opacity: 0.7,
                }}
              />
            </div>
            <div
              style={{
                height: 22,
                borderRadius: 8,
                padding: 5,
                backgroundColor: "var(--md-sys-color-tertiary-container)",
                display: "flex",
                alignItems: "flex-end",
              }}
            >
              <span
                style={{
                  height: 4,
                  width: "68%",
                  borderRadius: 99,
                  backgroundColor: "var(--md-sys-color-on-tertiary-container)",
                  opacity: 0.7,
                }}
              />
            </div>
          </div>
        );

      case "feature_grid":
      case "bookmarks":
      case "posts_feed":
        return (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 4 }}>
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                style={{
                  padding: 5,
                  borderRadius: 7,
                  backgroundColor:
                    idx === 1 && type === "feature_grid"
                      ? "var(--md-sys-color-secondary-container)"
                      : "var(--md-sys-color-surface-container)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 3,
                }}
              >
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: 3,
                    backgroundColor:
                      idx === 0
                        ? "var(--md-sys-color-primary)"
                        : idx === 1
                          ? "var(--md-sys-color-tertiary)"
                          : "var(--md-sys-color-secondary)",
                    opacity: 0.75,
                  }}
                />
                <span style={{ height: 4, width: "80%", borderRadius: 99, backgroundColor: "var(--md-sys-color-on-surface)", opacity: 0.45 }} />
              </div>
            ))}
          </div>
        );

      case "steps_flow":
        return (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 4,
              padding: "5px 7px",
              borderRadius: 8,
              backgroundColor: "var(--md-sys-color-surface-container)",
            }}
          >
            {[0, 1, 2].map((idx) => (
              <React.Fragment key={idx}>
                <span
                  style={{
                    width: 11,
                    height: 11,
                    borderRadius: "50%",
                    backgroundColor:
                      idx === 0
                        ? "var(--md-sys-color-primary)"
                        : "var(--md-sys-color-secondary-container)",
                    flexShrink: 0,
                  }}
                />
                <span
                  style={{
                    height: 4,
                    flex: 1,
                    borderRadius: 99,
                    backgroundColor: "var(--md-sys-color-outline-variant)",
                  }}
                />
              </React.Fragment>
            ))}
          </div>
        );

      case "media_showcase":
      case "gallery":
      case "split_feature":
        return (
          <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: 4 }}>
            <div
              style={{
                height: 24,
                borderRadius: 8,
                backgroundImage:
                  "linear-gradient(135deg, rgba(var(--md-sys-color-primary-container-rgb), 0.92), rgba(var(--md-sys-color-tertiary-container-rgb), 0.85))",
              }}
            />
            <div
              style={{
                height: 24,
                borderRadius: 8,
                padding: 5,
                backgroundColor: "var(--md-sys-color-surface-container)",
                display: "flex",
                flexDirection: "column",
                justifyContent: "center",
                gap: 3,
              }}
            >
              <span style={{ height: 4, width: "75%", borderRadius: 99, backgroundColor: "var(--md-sys-color-on-surface)", opacity: 0.55 }} />
              <span style={{ height: 3, width: "55%", borderRadius: 99, backgroundColor: "var(--md-sys-color-on-surface-variant)", opacity: 0.4 }} />
            </div>
          </div>
        );

      case "pricing_table":
        return (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 4 }}>
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                style={{
                  height: 24,
                  padding: 4,
                  borderRadius: 7,
                  backgroundColor:
                    idx === 1
                      ? "var(--md-sys-color-primary-container)"
                      : "var(--md-sys-color-surface-container)",
                  border:
                    idx === 1
                      ? "1px solid rgba(var(--md-sys-color-primary-rgb), 0.45)"
                      : "1px solid transparent",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                }}
              >
                <span
                  style={{
                    height: 4,
                    width: "65%",
                    borderRadius: 99,
                    backgroundColor:
                      idx === 1
                        ? "var(--md-sys-color-on-primary-container)"
                        : "var(--md-sys-color-on-surface)",
                    opacity: 0.65,
                  }}
                />
                <span
                  style={{
                    height: 5,
                    width: "100%",
                    borderRadius: 99,
                    backgroundColor:
                      idx === 1
                        ? "var(--md-sys-color-primary)"
                        : "var(--md-sys-color-outline-variant)",
                    opacity: idx === 1 ? 0.85 : 0.6,
                  }}
                />
              </div>
            ))}
          </div>
        );

      case "release_card":
      case "download_matrix":
        return (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 6,
              padding: "5px 7px",
              borderRadius: 8,
              backgroundColor: "var(--md-sys-color-tertiary-container)",
              color: "var(--md-sys-color-on-tertiary-container)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 5, flex: 1 }}>
              <span style={{ width: 12, height: 12, borderRadius: 4, backgroundColor: "currentColor", opacity: 0.25 }} />
              <span style={{ height: 4, width: "54%", borderRadius: 99, backgroundColor: "currentColor", opacity: 0.72 }} />
            </div>
            <span style={{ width: 22, height: 8, borderRadius: 99, backgroundColor: "currentColor", opacity: 0.55 }} />
          </div>
        );

      case "comparison_table":
        return (
          <div
            style={{
              padding: 4,
              borderRadius: 7,
              backgroundColor: "var(--md-sys-color-surface-container)",
              display: "grid",
              gridTemplateColumns: "1.3fr 1fr 1fr",
              gap: 3,
            }}
          >
            {[0, 1, 2, 3, 4, 5].map((cell) => (
              <span
                key={cell}
                style={{
                  height: 5,
                  borderRadius: 4,
                  backgroundColor:
                    cell % 3 === 1
                      ? "rgba(var(--md-sys-color-primary-rgb), 0.32)"
                      : "var(--md-sys-color-surface-container-highest)",
                }}
              />
            ))}
          </div>
        );

      case "markdown":
        return (
          <div style={{ display: "grid", gridTemplateColumns: "2.6fr 1fr", gap: 5 }}>
            <div
              style={{
                padding: 6,
                borderRadius: 8,
                backgroundColor: "var(--md-sys-color-surface-container)",
                display: "flex",
                flexDirection: "column",
                gap: 3,
              }}
            >
              <span style={{ height: 4, width: "55%", borderRadius: 99, backgroundColor: "var(--md-sys-color-on-surface)", opacity: 0.7 }} />
              <span style={{ height: 3, width: "92%", borderRadius: 99, backgroundColor: "var(--md-sys-color-on-surface-variant)", opacity: 0.42 }} />
              <span style={{ height: 3, width: "78%", borderRadius: 99, backgroundColor: "var(--md-sys-color-on-surface-variant)", opacity: 0.42 }} />
            </div>
            <div
              style={{
                padding: 5,
                borderRadius: 8,
                backgroundColor: "var(--md-sys-color-secondary-container)",
                display: "flex",
                flexDirection: "column",
                gap: 3,
              }}
            >
              <span style={{ height: 3, width: "80%", borderRadius: 99, backgroundColor: "var(--md-sys-color-on-secondary-container)", opacity: 0.65 }} />
              <span style={{ height: 3, width: "65%", borderRadius: 99, backgroundColor: "var(--md-sys-color-on-secondary-container)", opacity: 0.45 }} />
              <span style={{ height: 3, width: "70%", borderRadius: 99, backgroundColor: "var(--md-sys-color-on-secondary-container)", opacity: 0.45 }} />
            </div>
          </div>
        );

      case "testimonials":
      case "two_column":
        return (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 4 }}>
            {[0, 1].map((idx) => (
              <div
                key={idx}
                style={{
                  padding: 5,
                  borderRadius: 7,
                  backgroundColor:
                    idx === 1
                      ? "var(--md-sys-color-secondary-container)"
                      : "var(--md-sys-color-surface-container)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 3,
                }}
              >
                <span style={{ height: 3, width: "88%", borderRadius: 99, backgroundColor: "var(--md-sys-color-on-surface)", opacity: 0.42 }} />
                <span style={{ height: 3, width: "52%", borderRadius: 99, backgroundColor: "var(--md-sys-color-on-surface-variant)", opacity: 0.36 }} />
              </div>
            ))}
          </div>
        );

      case "code_card":
        return (
          <div
            style={{
              padding: "5px 7px",
              borderRadius: 7,
              backgroundColor: "var(--md-sys-color-surface-container-highest)",
              display: "flex",
              flexDirection: "column",
              gap: 3,
            }}
          >
            <span style={{ height: 3, width: "52%", borderRadius: 99, backgroundColor: "var(--md-sys-color-primary)", opacity: 0.72 }} />
            <span style={{ height: 3, width: "76%", borderRadius: 99, backgroundColor: "var(--md-sys-color-on-surface)", opacity: 0.45 }} />
          </div>
        );

      case "changelog":
        return (
          <div style={{ display: "flex", flexDirection: "column", gap: 3, paddingLeft: 6, borderLeft: "2px solid var(--md-sys-color-primary)" }}>
            <span style={{ height: 4, width: "68%", borderRadius: 99, backgroundColor: "var(--md-sys-color-on-surface)", opacity: 0.55 }} />
            <span style={{ height: 3, width: "48%", borderRadius: 99, backgroundColor: "var(--md-sys-color-on-surface-variant)", opacity: 0.4 }} />
          </div>
        );

      case "faq":
      case "grouped_faq":
        return (
          <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
            <div
              style={{
                height: 9,
                padding: "0 6px",
                borderRadius: 6,
                backgroundColor: "var(--md-sys-color-secondary-container)",
                display: "flex",
                alignItems: "center",
              }}
            >
              <span style={{ height: 3, width: "58%", borderRadius: 99, backgroundColor: "var(--md-sys-color-on-secondary-container)", opacity: 0.7 }} />
            </div>
            <div
              style={{
                height: 7,
                padding: "0 6px",
                borderRadius: 6,
                backgroundColor: "var(--md-sys-color-surface-container)",
                display: "flex",
                alignItems: "center",
              }}
            >
              <span style={{ height: 3, width: "44%", borderRadius: 99, backgroundColor: "var(--md-sys-color-on-surface-variant)", opacity: 0.42 }} />
            </div>
          </div>
        );

      case "cta_banner":
        return (
          <div
            style={{
              padding: "6px 8px",
              borderRadius: 9,
              backgroundColor: accent.soft,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 6,
            }}
          >
            <span style={{ height: 4, width: "52%", borderRadius: 99, backgroundColor: "var(--md-sys-color-on-surface)", opacity: 0.65 }} />
            <span style={{ width: 26, height: 9, borderRadius: 99, backgroundColor: "var(--md-sys-color-primary)", opacity: 0.85 }} />
          </div>
        );
    }
  };

  return (
    <div key={key} title={label}>
      {renderInner(block.type)}
    </div>
  );
}

function TemplateWireframePreview({
  template,
  selected,
}: {
  template: ExtendedStarterTemplate;
  selected: boolean;
}) {
  const previewBlocks = template.blocks.slice(0, 5);
  const extraCount = Math.max(0, template.blocks.length - previewBlocks.length);

  return (
    <div
      aria-hidden="true"
      style={{
        padding: 10,
        borderRadius: "var(--tp-radius-sm)",
        backgroundColor: "var(--md-sys-color-surface-container-lowest)",
        border: selected
          ? "1px solid rgba(var(--md-sys-color-primary-rgb), 0.45)"
          : "1px solid var(--tp-border-subtle)",
        display: "flex",
        flexDirection: "column",
        gap: 5,
        minHeight: 118,
      }}
    >
      {previewBlocks.map((block, idx) =>
        renderWireframeBlockRow(block, idx, template.previewAccentTone),
      )}
      {extraCount > 0 ? (
        <div
          style={{
            marginTop: "auto",
            paddingTop: 2,
            display: "flex",
            justifyContent: "flex-end",
            fontSize: "0.7rem",
            fontWeight: 650,
            color: "var(--md-sys-color-on-surface-variant)",
          }}
        >
          另有 {extraCount} 个内容区块
        </div>
      ) : null}
    </div>
  );
}

export function TemplateGalleryModal({
  open,
  templates,
  initialTitle = "",
  initialSlug = "",
  onClose,
  onCreate,
}: TemplateGalleryModalProps) {
  const headingId = useId();
  const normalizedTemplates = useMemo(
    () => templates.map(normalizeTemplate),
    [templates],
  );

  const [activeCategory, setActiveCategory] = useState<CategoryFilter>("全部");
  const [selectedId, setSelectedId] = useState<string>("");
  const [titleInput, setTitleInput] = useState<string>(initialTitle);
  const [slugInput, setSlugInput] = useState<string>(initialSlug);
  const [slugTouched, setSlugTouched] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string>("");

  useEffect(() => {
    if (!open) return;
    setActiveCategory("全部");
    setTitleInput(initialTitle);
    setSlugInput(initialSlug);
    setSlugTouched(Boolean(initialSlug.trim()));
    setSubmitError("");
    setSubmitting(false);

    const first = normalizedTemplates[0];
    if (first) {
      setSelectedId((prev) =>
        normalizedTemplates.some((item) => item.id === prev) ? prev : first.id,
      );
    }
  }, [open, initialTitle, initialSlug, normalizedTemplates]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !submitting) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, submitting, onClose]);

  const categoryCounts = useMemo(() => {
    const counts: Record<CategoryFilter, number> = {
      全部: normalizedTemplates.length,
      综合门户: 0,
      个人作品集: 0,
      开发者工具: 0,
      产品发布: 0,
      文档与文章: 0,
    };
    for (const item of normalizedTemplates) {
      counts[item.category] = (counts[item.category] ?? 0) + 1;
    }
    return counts;
  }, [normalizedTemplates]);

  const filteredTemplates = useMemo(() => {
    if (activeCategory === "全部") return normalizedTemplates;
    return normalizedTemplates.filter((item) => item.category === activeCategory);
  }, [normalizedTemplates, activeCategory]);

  const selectedTemplate = useMemo(() => {
    return (
      normalizedTemplates.find((item) => item.id === selectedId) ??
      filteredTemplates[0] ??
      normalizedTemplates[0]
    );
  }, [normalizedTemplates, filteredTemplates, selectedId]);

  const slugCheck = useMemo(() => getPlainChineseSlugValidation(slugInput), [slugInput]);

  if (!open) return null;

  const handleSelectTemplate = (tpl: ExtendedStarterTemplate) => {
    triggerHaptic("tap");
    setSelectedId(tpl.id);
    setSubmitError("");
    if (!slugTouched && !slugInput.trim()) {
      const suggested = SUGGESTED_SLUGS[tpl.id];
      if (suggested) {
        setSlugInput(suggested);
      }
    }
  };

  const handleSuggestSlug = () => {
    if (!selectedTemplate) return;
    triggerHaptic("tap");
    const base = SUGGESTED_SLUGS[selectedTemplate.id] ?? "new-page";
    setSlugInput(base);
    setSlugTouched(true);
    setSubmitError("");
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedTemplate || submitting) return;
    setSlugTouched(true);

    if (!slugCheck.valid) {
      setSubmitError(slugCheck.message);
      return;
    }

    const finalTitle = titleInput.trim() || selectedTemplate.name;
    const finalPageType: "page" | "post" =
      selectedTemplate.pageType === "post" ? "post" : "page";

    setSubmitting(true);
    setSubmitError("");
    try {
      await onCreate({
        templateId: selectedTemplate.id,
        template: selectedTemplate,
        title: finalTitle,
        slug: slugCheck.normalized,
        pageType: finalPageType,
      });
    } catch (err) {
      const msg =
        err instanceof Error && err.message.trim()
          ? err.message
          : "创建草稿未能完成，请检查页面路径是否已被占用后重试。";
      setSubmitError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="adm-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      onClick={(ev) => {
        if (ev.target === ev.currentTarget && !submitting) {
          onClose();
        }
      }}
    >
      <div
        className="adm-modal-dialog"
        style={{ width: "min(100%, 980px)", maxHeight: "90dvh" }}
      >
        {/* Header */}
        <div className="adm-row adm-row--between" style={{ gap: 12 }}>
          <div className="adm-row" style={{ gap: 10, minWidth: 0 }}>
            <span
              style={{
                width: 38,
                height: 38,
                borderRadius: 12,
                backgroundColor: "var(--md-sys-color-primary-container)",
                color: "var(--md-sys-color-on-primary-container)",
                display: "inline-grid",
                placeItems: "center",
                flexShrink: 0,
              }}
              aria-hidden="true"
            >
              <MaterialIcon name="layout" size={20} />
            </span>
            <div style={{ minWidth: 0 }}>
              <h2
                id={headingId}
                style={{ margin: 0, fontSize: "1.12rem", fontWeight: 780, lineHeight: 1.25 }}
              >
                选择页面起手模板
              </h2>
              <p
                style={{
                  margin: "2px 0 0",
                  fontSize: "0.82rem",
                  color: "var(--md-sys-color-on-surface-variant)",
                }}
              >
                按使用场景挑好版式结构，创建后会在草稿状态打开编辑，随时可调整区块与配色。
              </p>
            </div>
          </div>
          <button
            type="button"
            className="adm-icon-chip-btn"
            onClick={onClose}
            disabled={submitting}
            aria-label="关闭模板选择窗口"
          >
            <MaterialIcon name="close" size={16} />
            <span>关闭</span>
          </button>
        </div>

        {/* Category Filter Chips */}
        <div
          className="adm-row"
          role="tablist"
          aria-label="按场景筛选页面模板"
          style={{ gap: 8, flexWrap: "wrap" }}
        >
          {FILTER_OPTIONS.map((cat) => {
            const active = activeCategory === cat;
            const count = categoryCounts[cat] ?? 0;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={active}
                className="tp-feed-filter-chip tp-press-morph"
                data-active={active ? "true" : "false"}
                onClick={() => {
                  triggerHaptic("tap");
                  setActiveCategory(cat);
                }}
                style={{
                  minHeight: 36,
                  padding: "0 14px",
                  borderRadius: "var(--tp-radius-pill)",
                  border: active
                    ? "1px solid rgba(var(--md-sys-color-primary-rgb), 0.45)"
                    : "1px solid var(--tp-border-default)",
                  backgroundColor: active
                    ? "var(--md-sys-color-primary-container)"
                    : "var(--md-sys-color-surface-container-low)",
                  color: active
                    ? "var(--md-sys-color-on-primary-container)"
                    : "var(--md-sys-color-on-surface)",
                  fontWeight: active ? 720 : 580,
                  fontSize: "0.84rem",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  cursor: "pointer",
                }}
              >
                <span>{cat}</span>
                <span
                  style={{
                    fontSize: "0.74rem",
                    opacity: active ? 0.92 : 0.72,
                  }}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Visual Template Gallery Grid */}
        <div className="adm-media-scroll" style={{ paddingRight: 4 }}>
          {filteredTemplates.length === 0 ? (
            <div
              className="adm-card"
              style={{
                alignItems: "center",
                textAlign: "center",
                padding: "28px 18px",
                gap: 10,
              }}
            >
              <MaterialIcon name="compass" size={26} />
              <strong>该分类下暂无可选模板</strong>
              <p
                style={{
                  margin: 0,
                  fontSize: "0.85rem",
                  color: "var(--md-sys-color-on-surface-variant)",
                }}
              >
                可以切回“全部”查看全部预置起手模板，或直接使用空白起手页自由搭建。
              </p>
              <button
                type="button"
                className="tp-btn tp-btn--tonal tp-btn--sm"
                onClick={() => setActiveCategory("全部")}
              >
                查看全部模板
              </button>
            </div>
          ) : (
            <div
              role="radiogroup"
              aria-label="页面模板列表"
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(min(240px, 100%), 1fr))",
                gap: 12,
                gridAutoFlow: "row",
              }}
            >
              {filteredTemplates.map((tpl) => {
                const isSelected = selectedTemplate?.id === tpl.id;
                const shownChips = tpl.highlightBlocks.slice(0, 4);
                const hiddenChipCount = Math.max(0, tpl.highlightBlocks.length - shownChips.length);

                return (
                  <button
                    key={tpl.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => handleSelectTemplate(tpl)}
                    style={{
                      textAlign: "left",
                      padding: 14,
                      borderRadius: "var(--tp-radius-md)",
                      border: isSelected
                        ? "2px solid var(--md-sys-color-primary)"
                        : "1px solid var(--tp-border-default)",
                      backgroundColor: isSelected
                        ? "rgba(var(--md-sys-color-primary-container-rgb), 0.34)"
                        : "var(--md-sys-color-surface-container-low)",
                      color: "var(--md-sys-color-on-surface)",
                      display: "flex",
                      flexDirection: "column",
                      gap: 10,
                      cursor: "pointer",
                      transition:
                        "border-color var(--tp-dur-fast) var(--tp-ease-standard), background-color var(--tp-dur-fast) var(--tp-ease-standard)",
                    }}
                  >
                    {/* Miniature Block Wireframe */}
                    <TemplateWireframePreview template={tpl} selected={isSelected} />

                    {/* Template Title & Selection Badge */}
                    <div
                      style={{
                        display: "flex",
                        alignItems: "flex-start",
                        justifyContent: "space-between",
                        gap: 8,
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <strong style={{ fontSize: "0.96rem", display: "block", lineHeight: 1.3 }}>
                          {tpl.name}
                        </strong>
                        <div
                          style={{
                            display: "flex",
                            flexWrap: "wrap",
                            alignItems: "center",
                            gap: 6,
                            marginTop: 4,
                            fontSize: "0.75rem",
                            color: "var(--md-sys-color-on-surface-variant)",
                          }}
                        >
                          <span className="tp-chip tp-chip--secondary" style={{ minHeight: 22, padding: "1px 8px", fontSize: "0.72rem" }}>
                            {tpl.category}
                          </span>
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
                            <MaterialIcon name="clock" size={13} />
                            <span>约 {tpl.estimatedMinutes} 分钟</span>
                          </span>
                          <span>共 {tpl.blocks.length} 个区块</span>
                        </div>
                      </div>

                      {isSelected ? (
                        <span
                          style={{
                            color: "var(--md-sys-color-primary)",
                            display: "inline-flex",
                            alignItems: "center",
                            flexShrink: 0,
                          }}
                          aria-label="已选中此模板"
                        >
                          <MaterialIcon name="check_circle" size={20} />
                        </span>
                      ) : null}
                    </div>

                    {/* Concise Description */}
                    <p
                      style={{
                        margin: 0,
                        fontSize: "0.82rem",
                        lineHeight: 1.5,
                        color: "var(--md-sys-color-on-surface-variant)",
                      }}
                    >
                      {tpl.description}
                    </p>

                    {/* Included Block Chips */}
                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        gap: 5,
                        marginTop: "auto",
                        paddingTop: 2,
                      }}
                    >
                      {shownChips.map((chip) => (
                        <span
                          key={chip}
                          className="tp-chip tp-chip--surface"
                          style={{
                            minHeight: 22,
                            padding: "1px 8px",
                            fontSize: "0.72rem",
                            fontWeight: 560,
                          }}
                        >
                          {chip}
                        </span>
                      ))}
                      {hiddenChipCount > 0 ? (
                        <span
                          className="tp-chip tp-chip--tertiary"
                          style={{
                            minHeight: 22,
                            padding: "1px 8px",
                            fontSize: "0.72rem",
                          }}
                        >
                          +{hiddenChipCount} 项
                        </span>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Selected Template Summary + Live-Validated Create Form */}
        {selectedTemplate ? (
          <form
            onSubmit={handleSubmit}
            style={{
              padding: 14,
              borderRadius: "var(--tp-radius-md)",
              backgroundColor: "var(--md-sys-color-surface-container)",
              border: "1px solid var(--tp-border-default)",
              display: "flex",
              flexDirection: "column",
              gap: 12,
            }}
          >
            {/* Selected Template Highlights */}
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
              }}
            >
              <div className="adm-row" style={{ gap: 8, flexWrap: "wrap" }}>
                <span className="tp-chip tp-chip--primary">
                  <MaterialIcon name="sparkles" size={13} />
                  <span>当前已选：{selectedTemplate.name}</span>
                </span>
                <span
                  style={{
                    fontSize: "0.8rem",
                    color: "var(--md-sys-color-on-surface-variant)",
                  }}
                >
                  预计整理耗时约 {selectedTemplate.estimatedMinutes} 分钟 · 含{" "}
                  {selectedTemplate.blocks.length} 个区块
                </span>
              </div>
              <button
                type="button"
                className="adm-icon-chip-btn"
                onClick={handleSuggestSlug}
                disabled={submitting}
              >
                <MaterialIcon name="wand" size={14} />
                <span>自动填入建议路径</span>
              </button>
            </div>

            {selectedTemplate.previewSummaryPoints.length > 0 ? (
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: "6px 14px",
                  fontSize: "0.8rem",
                  color: "var(--md-sys-color-on-surface-variant)",
                }}
              >
                {selectedTemplate.previewSummaryPoints.map((point) => (
                  <span
                    key={point}
                    style={{ display: "inline-flex", alignItems: "center", gap: 5 }}
                  >
                    <MaterialIcon name="check_circle" size={14} />
                    <span>{point}</span>
                  </span>
                ))}
              </div>
            ) : null}

            {/* Title + Slug Inputs */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(min(220px, 100%), 1fr))",
                gap: 10,
              }}
            >
              <label style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                <span style={{ fontSize: "0.82rem", fontWeight: 680 }}>页面标题</span>
                <input
                  type="text"
                  className="adm-input"
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  placeholder={`留空将默认使用「${selectedTemplate.name}」`}
                  maxLength={120}
                  disabled={submitting}
                />
                <span
                  style={{
                    fontSize: "0.75rem",
                    color: "var(--md-sys-color-on-surface-variant)",
                  }}
                >
                  将显示在页面顶部与浏览器标题栏中，后续随时可改。
                </span>
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                <span style={{ fontSize: "0.82rem", fontWeight: 680 }}>访问路径</span>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span
                    className="tp-mono"
                    style={{
                      padding: "0 10px",
                      minHeight: 40,
                      borderRadius: "var(--tp-radius-sm)",
                      backgroundColor: "var(--md-sys-color-surface-container-highest)",
                      color: "var(--md-sys-color-on-surface-variant)",
                      display: "inline-flex",
                      alignItems: "center",
                      fontSize: "0.86rem",
                      flexShrink: 0,
                    }}
                    aria-hidden="true"
                  >
                    /
                  </span>
                  <input
                    type="text"
                    className="adm-input tp-mono"
                    style={{
                      flex: 1,
                      borderColor:
                        slugTouched && !slugCheck.valid
                          ? "var(--md-sys-color-error)"
                          : slugCheck.valid
                            ? "rgba(var(--md-sys-color-primary-rgb), 0.55)"
                            : undefined,
                    }}
                    value={slugInput}
                    onChange={(e) => {
                      setSlugInput(e.target.value);
                      setSlugTouched(true);
                      setSubmitError("");
                    }}
                    onBlur={() => setSlugTouched(true)}
                    placeholder={SUGGESTED_SLUGS[selectedTemplate.id] ?? "my-page"}
                    aria-invalid={slugTouched && !slugCheck.valid}
                    disabled={submitting}
                  />
                </div>
                <span
                  style={{
                    fontSize: "0.75rem",
                    color:
                      slugTouched && !slugCheck.valid
                        ? "var(--md-sys-color-error)"
                        : slugCheck.valid
                          ? "var(--md-sys-color-primary)"
                          : "var(--md-sys-color-on-surface-variant)",
                  }}
                >
                  {slugTouched || slugInput.trim()
                    ? slugCheck.message
                    : "仅使用小写英文字母、数字、短横线或单斜杠，例如 about 或 guides/start。"}
                </span>
              </label>
            </div>

            {submitError ? (
              <div
                className="adm-notice adm-notice--error"
                role="alert"
                style={{ display: "flex", alignItems: "center", gap: 8 }}
              >
                <MaterialIcon name="warning" size={16} />
                <span>{submitError}</span>
              </div>
            ) : null}

            {/* Footer Actions */}
            <div className="adm-row adm-row--between" style={{ gap: 10 }}>
              <span
                style={{
                  fontSize: "0.78rem",
                  color: "var(--md-sys-color-on-surface-variant)",
                }}
              >
                新页面将以草稿状态创建，不会立即对外公开。
              </span>
              <div className="adm-row" style={{ gap: 8 }}>
                <button
                  type="button"
                  className="tp-btn tp-btn--outlined tp-btn--sm"
                  onClick={onClose}
                  disabled={submitting}
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="tp-btn tp-btn--filled"
                  disabled={submitting || !slugCheck.valid}
                >
                  <MaterialIcon name="rocket" size={16} />
                  <span>{submitting ? "正在创建草稿..." : "使用此模板创建草稿"}</span>
                </button>
              </div>
            </div>
          </form>
        ) : null}
      </div>
    </div>
  );
}
