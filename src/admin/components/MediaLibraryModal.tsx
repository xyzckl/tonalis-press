import React, { useMemo, useState } from "react";
import type { MediaAsset } from "../../shared/types";
import { adminApi } from "../api";
import { MediaSecurityPolicyCard } from "../security";
import { ConfirmDialog } from "../ui";
import { MaterialIcon } from "./Md3Controls";

/**
 * Browser-side Canvas WebP compression before R2 upload.
 * Keeps SVGs, GIFs, and already-tiny images untouched; scales >1920px images smoothly.
 */
export async function compressImageForUpload(file: File): Promise<File> {
  if (
    !file.type.startsWith("image/") ||
    file.type === "image/svg+xml" ||
    file.type === "image/gif" ||
    file.size < 45 * 1024
  ) {
    return file;
  }

  try {
    const bitmap = await createImageBitmap(file);
    const maxDim = 1920;
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return file;
    }
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", 0.86),
    );
    if (!blob || blob.size >= file.size) {
      return file;
    }
    const baseName = file.name.replace(/\.[^.]+$/, "");
    return new File([blob], `${baseName}.webp`, { type: "image/webp" });
  } catch {
    return file;
  }
}

export function MediaLibraryModal({
  open,
  media,
  r2Enabled,
  onClose,
  onSelect,
  onChanged,
  onToast,
}: {
  open: boolean;
  media: MediaAsset[];
  r2Enabled: boolean;
  onClose: () => void;
  onSelect?: (url: string) => void;
  onChanged: () => Promise<void>;
  onToast: (msg: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [extUrl, setExtUrl] = useState("");
  const [extName, setExtName] = useState("");
  const [busy, setBusy] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<MediaAsset | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return media;
    return media.filter(
      (item) =>
        item.name.toLowerCase().includes(q) || item.url.toLowerCase().includes(q),
    );
  }, [media, query]);

  if (!open) return null;

  const handleUpload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const optimized = await compressImageForUpload(file);
      const res = await adminApi.uploadMedia(optimized);
      await onChanged();
      onToast(
        optimized.size < file.size
          ? `已压缩并上传（${Math.round(optimized.size / 1024)} KB）`
          : "图片已上传至媒体库",
      );
      if (onSelect) {
        onSelect(res.url);
        onClose();
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : "上传失败");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveExternal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extUrl.trim()) return;
    setBusy(true);
    try {
      const res = await adminApi.addExternalMedia(extUrl.trim(), extName.trim());
      setExtUrl("");
      setExtName("");
      await onChanged();
      onToast("已收录外部图片到媒体库");
      if (onSelect) {
        onSelect(res.url);
        onClose();
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : "收录失败");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="adm-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="可视化媒体库"
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) onClose();
      }}
    >
      <div className="adm-modal-dialog">
        <div className="adm-row adm-row--between">
          <div className="adm-row" style={{ gap: 8 }}>
            <MaterialIcon name="folder" size={20} />
            <strong style={{ fontSize: "1.08rem" }}>媒体库</strong>
            <span className="tp-chip tp-chip--secondary tp-mono">{media.length}</span>
          </div>
          <button type="button" className="adm-icon-chip-btn" onClick={onClose}>
            关闭
          </button>
        </div>

        <MediaSecurityPolicyCard usedCount={media.length} r2Enabled={r2Enabled} compact />

        {/* Upload or External URL Bar */}
        <div className="adm-card adm-card--tonal" style={{ gap: 10 }}>
          <div className="adm-row adm-row--between">
            <input
              className="adm-input"
              style={{ flex: "1 1 180px" }}
              placeholder="检索媒体名称或地址..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {r2Enabled ? (
              <label className="tp-btn tp-btn--filled tp-btn--sm" style={{ cursor: "pointer" }}>
                <MaterialIcon name="upload" size={16} />
                <span>{busy ? "安全校验与上传中..." : "上传图片"}</span>
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  disabled={busy}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    void handleUpload(f);
                  }}
                />
              </label>
            ) : (
              <span className="tp-chip tp-chip--surface">未连接云存储，支持收录外链图片</span>
            )}
          </div>

          <form className="adm-row" onSubmit={handleSaveExternal}>
            <input
              className="adm-input tp-mono"
              style={{ flex: "2 1 200px" }}
              placeholder="收录 HTTPS 图片地址..."
              value={extUrl}
              onChange={(e) => setExtUrl(e.target.value)}
            />
            <input
              className="adm-input"
              style={{ flex: "1 1 120px" }}
              placeholder="备注名称"
              value={extName}
              onChange={(e) => setExtName(e.target.value)}
            />
            <button type="submit" className="tp-btn tp-btn--tonal tp-btn--sm" disabled={busy}>
              收录外链
            </button>
          </form>
        </div>

        {/* Media Grid */}
        <div className="adm-media-scroll">
          {filtered.length === 0 ? (
            <div className="adm-notice">暂无匹配的媒体资产，请上传图片或收录 HTTPS 外部图链。</div>
          ) : (
            <div className="adm-media-grid">
              {filtered.map((item) => (
                <div key={item.id} className="adm-media-card">
                  <div className="adm-media-thumb">
                    <img src={item.url} alt={item.name} loading="lazy" />
                  </div>
                  <div className="adm-media-meta">
                    <strong className="adm-media-name" title={item.name}>
                      {item.name}
                    </strong>
                    <span className="tp-mono" style={{ fontSize: "0.72rem", opacity: 0.72 }}>
                      {item.source === "r2"
                        ? `R2 · ${Math.max(1, Math.round(item.sizeBytes / 1024))} KB`
                        : "外链"}
                    </span>
                  </div>
                  <div className="adm-row" style={{ gap: 6 }}>
                    {onSelect ? (
                      <button
                        type="button"
                        className="tp-btn tp-btn--filled tp-btn--sm"
                        style={{ flex: 1 }}
                        onClick={() => {
                          onSelect(item.url);
                          onClose();
                        }}
                      >
                        选用
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="adm-icon-chip-btn"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(item.url);
                          onToast("图片地址已复制");
                        } catch {
                          onToast(item.url);
                        }
                      }}
                    >
                      复制
                    </button>
                    <button
                      type="button"
                      className="adm-icon-chip-btn adm-icon-chip-btn--danger"
                      onClick={() => setPendingDelete(item)}
                    >
                      删
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <ConfirmDialog
          open={Boolean(pendingDelete)}
          title="移除媒体文件"
          description={
            pendingDelete
              ? `确定要从媒体库中移除「${pendingDelete.name}」吗？`
              : ""
          }
          tone="error"
          iconName="trash"
          note="若页面中仍引用了此图片地址，移除后对应位置可能无法正常显示。"
          confirmLabel="确认移除"
          loading={busy}
          onCancel={() => setPendingDelete(null)}
          onConfirm={async () => {
            if (!pendingDelete) return;
            setBusy(true);
            try {
              await adminApi.deleteMedia(pendingDelete.id);
              setPendingDelete(null);
              await onChanged();
              onToast("已从媒体库移除");
            } catch (err) {
              onToast(err instanceof Error ? err.message : "移除失败");
            } finally {
              setBusy(false);
            }
          }}
        />
      </div>
    </div>
  );
}
