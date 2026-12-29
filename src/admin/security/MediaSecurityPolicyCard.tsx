import React from "react";
import { MaterialIcon } from "../components/Md3Controls";

export interface MediaSecurityPolicyCardProps {
  usedCount: number;
  maxCount?: number;
  maxFileSizeMb?: number;
  maxResolutionPx?: number;
  r2Enabled?: boolean;
  compact?: boolean;
}

interface PolicyRuleItem {
  id: string;
  icon: "shield" | "image" | "lock" | "check_circle";
  title: string;
  description: string;
}

export function MediaSecurityPolicyCard({
  usedCount,
  maxCount = 500,
  maxFileSizeMb = 8,
  maxResolutionPx = 4096,
  r2Enabled = true,
  compact = false,
}: MediaSecurityPolicyCardProps) {
  const safeMax = Math.max(1, Math.round(maxCount));
  const safeUsed = Math.max(0, Math.round(usedCount));
  const ratio = Math.min(1, safeUsed / safeMax);
  const percent = Math.round(ratio * 100);

  const quotaLevel: "normal" | "warning" | "critical" =
    percent >= 95 ? "critical" : percent >= 75 ? "warning" : "normal";

  const rules: PolicyRuleItem[] = [
    {
      id: "magic-mime",
      icon: "shield",
      title: "格式与真实文件内容校验",
      description: `校验文件头部真实类型，拦截伪装后缀，单文件不超过 ${maxFileSizeMb} MB`,
    },
    {
      id: "resolution",
      icon: "image",
      title: "图片分辨率上限",
      description: `单边不超过 ${maxResolutionPx} 像素，防止超大图片拖慢页面加载`,
    },
    {
      id: "vector-sanitize",
      icon: "lock",
      title: "矢量图脚本拦截",
      description: "自动清理矢量图片中的脚本、事件属性与外部危险引用",
    },
    {
      id: "filename-dedupe",
      icon: "check_circle",
      title: "文件名净化与重复检测",
      description: "自动清理异常文件名并识别重复文件，避免空间浪费与路径冲突",
    },
  ];

  return (
    <section
      className={`adm-media-policy-card${compact ? " adm-media-policy-card--compact" : ""}`}
      aria-label="媒体上传安全防护与配额状态"
    >
      <div className="adm-media-policy-head">
        <div className="adm-media-policy-title-group">
          <MaterialIcon name="shield" size={18} />
          <strong>媒体上传安全防护</strong>
        </div>
        <span className={`tp-chip ${r2Enabled ? "tp-chip--primary" : "tp-chip--surface"}`}>
          {r2Enabled ? "文件存储防护已生效" : "外链收录防护已生效"}
        </span>
      </div>

      <div className="adm-media-policy-rules" role="list">
        {rules.map((rule) => (
          <div key={rule.id} role="listitem" className="adm-media-policy-rule">
            <span className="adm-media-policy-rule-icon" aria-hidden="true">
              <MaterialIcon name={rule.icon} size={15} />
            </span>
            <div className="adm-media-policy-rule-body">
              <span className="adm-media-policy-rule-title">{rule.title}</span>
              {!compact ? (
                <span className="adm-media-policy-rule-desc">{rule.description}</span>
              ) : null}
            </div>
          </div>
        ))}
      </div>

      <div className="adm-media-policy-quota">
        <div className="adm-media-policy-quota-row">
          <span className="adm-media-policy-quota-label">媒体库配额使用</span>
          <span className={`adm-media-policy-quota-val adm-media-policy-quota-val--${quotaLevel} tp-mono`}>
            {safeUsed} / {safeMax} 项（{percent}%）
          </span>
        </div>

        <div
          className="adm-media-policy-bar-track"
          role="progressbar"
          aria-label="媒体库配额使用进度"
          aria-valuenow={safeUsed}
          aria-valuemin={0}
          aria-valuemax={safeMax}
        >
          <div
            className={`adm-media-policy-bar-fill adm-media-policy-bar-fill--${quotaLevel}`}
            style={{ width: `${percent}%` }}
          />
        </div>

        {quotaLevel === "critical" ? (
          <p className="adm-media-policy-quota-tip adm-media-policy-quota-tip--critical">
            <MaterialIcon name="error" size={14} />
            <span>媒体库已接近或达到容量上限，请先清理闲置图片后再继续上传。</span>
          </p>
        ) : quotaLevel === "warning" ? (
          <p className="adm-media-policy-quota-tip adm-media-policy-quota-tip--warning">
            <MaterialIcon name="warning" size={14} />
            <span>媒体库容量已使用超过四分之三，建议定期清理不再使用的图片。</span>
          </p>
        ) : null}
      </div>
    </section>
  );
}
