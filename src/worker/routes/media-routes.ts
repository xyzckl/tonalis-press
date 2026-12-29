/**
 * Tonalis Press — Hardened Media Upload & Integrity Inspection Hono Routes
 * Performs binary magic-byte inspection, strict SVG sanitization/rejection,
 * dimension & decompression-bomb protection, SHA-256 deduplication, site quota enforcement,
 * clean-byte R2 storage, `media_integrity` persistence, and admin audit trail logging.
 */
import type { Context, Hono } from "hono";
import type { MediaAsset, MediaIntegrityMeta } from "../../shared/types";
import { sanitizeUrl, validateExternalHttpsUrl } from "../../shared/validation";
import { listMediaAssets, upsertMediaAsset } from "../db";
import {
  MEDIA_SECURITY_LIMITS,
  checkMediaQuotaAndDuplicate,
  hashAuditActorIp,
  listMediaIntegrityMap,
  recordAdminAudit,
  recordMediaIntegrity,
  redactUrlCredentials,
  sanitizeMediaFilename,
  validateMediaUpload,
} from "../security/index";
import type { SecurityRouteEnv } from "./security-routes";

export interface HardenedMediaRoutesDeps<TEnv extends SecurityRouteEnv = SecurityRouteEnv> {
  getSessionSecret?: (env: TEnv) => string;
  maxAssets?: number;
  /**
   * When true, also mounts `POST /api/admin/media` directly on the Hono app.
   * Keep false if `src/worker/index.ts` already binds `POST /api/admin/media` and delegates to `handleHardenedMediaUpload`.
   */
  mountPrimaryUploadRoute?: boolean;
}

export interface MediaAssetWithIntegrity extends MediaAsset {
  integrity: MediaIntegrityMeta | null;
}

function resolveSessionSecret<TEnv extends SecurityRouteEnv>(
  env: TEnv,
  deps?: HardenedMediaRoutesDeps<TEnv>,
): string {
  if (deps?.getSessionSecret) {
    return deps.getSessionSecret(env);
  }
  return env.SESSION_SECRET || env.ADMIN_PASSWORD || "";
}

async function handleExternalMediaRegistration<TEnv extends SecurityRouteEnv>(
  c: Context<{ Bindings: TEnv }>,
  actorIpHash: string,
  maxAssets: number,
): Promise<Response> {
  let body: { url?: string; name?: string };
  try {
    body = (await c.req.json()) as { url?: string; name?: string };
  } catch {
    return c.json({ error: "请求数据格式无效，请检查输入的图片信息后重试。" }, 400);
  }

  const rawUrl = typeof body.url === "string" ? body.url.trim() : "";
  const safeUrl = sanitizeUrl(rawUrl, true);
  if (!safeUrl) {
    await recordAdminAudit(c.env.DB, {
      action: "media.external",
      category: "media",
      outcome: "blocked",
      actorIpHash,
      targetType: "media",
      summary: "拦截无效协议的外部图片链接收录请求",
      details: { reason: "invalid_url" },
    });
    return c.json({ error: "请输入有效的站内图片路径或公网加密图片链接。" }, 400);
  }

  if (safeUrl.startsWith("http://") || safeUrl.startsWith("https://")) {
    const check = validateExternalHttpsUrl(safeUrl);
    if (!check.valid) {
      await recordAdminAudit(c.env.DB, {
        action: "media.external",
        category: "media",
        outcome: "blocked",
        actorIpHash,
        targetType: "media",
        summary: "拦截不安全或指向内网地址的外部图片链接",
        details: { url: redactUrlCredentials(safeUrl) },
      });
      return c.json(
        { error: "仅支持公网可访问的加密图片地址，已拦截不安全或内网链接。" },
        400,
      );
    }
  }

  const quotaCheck = await checkMediaQuotaAndDuplicate(c.env.DB, "", { maxAssets });
  if (!quotaCheck.allowed) {
    await recordAdminAudit(c.env.DB, {
      action: "media.external",
      category: "media",
      outcome: "blocked",
      actorIpHash,
      targetType: "media",
      summary: "媒体库达到容量上限，已拦截外部图片收录",
      details: { currentCount: quotaCheck.currentCount, maxAssets: quotaCheck.maxAssets },
    });
    return c.json(
      { error: quotaCheck.error || "当前媒体库已达到容量上限，请先清理闲置图片后再试。" },
      400,
    );
  }

  const fallbackName = safeUrl.split("/").pop()?.split("?")[0] || "外部图片";
  const cleanName = (typeof body.name === "string" && body.name.trim() ? body.name.trim() : fallbackName).slice(
    0,
    120,
  );

  const asset = await upsertMediaAsset(c.env.DB, {
    url: safeUrl,
    name: cleanName,
    mimeType: "image/*",
    sizeBytes: 0,
    source: "external",
  });

  await recordAdminAudit(c.env.DB, {
    action: "media.external",
    category: "media",
    outcome: "success",
    actorIpHash,
    targetType: "media",
    targetId: asset.id,
    summary: `收录外部图片资源「${asset.name}」`,
    details: { url: redactUrlCredentials(asset.url), source: "external" },
  });

  return c.json({ url: asset.url, asset, deduplicated: false }, 201);
}

/**
 * Reusable hardened media upload handler.
 * Can be called directly from `POST /api/admin/media` or mounted via `registerHardenedMediaRoutes`.
 */
export async function handleHardenedMediaUpload<TEnv extends SecurityRouteEnv>(
  c: Context<{ Bindings: TEnv }>,
  deps?: HardenedMediaRoutesDeps<TEnv>,
): Promise<Response> {
  const secret = resolveSessionSecret(c.env, deps);
  const actorIpHash = await hashAuditActorIp(c.req.raw, secret);
  const maxAssets = deps?.maxAssets ?? MEDIA_SECURITY_LIMITS.maxAssetsPerSite;
  const contentType = c.req.header("Content-Type") || "";

  // Branch 1: External HTTPS Image URL Bookmark
  if (contentType.includes("application/json")) {
    return handleExternalMediaRegistration(c, actorIpHash, maxAssets);
  }

  // Branch 2: Hardened Binary Image Upload to R2
  if (!c.env.MEDIA) {
    return c.json(
      {
        error: "当前尚未挂载独立图片存储空间，暂无法直接上传文件。请先在部署配置中绑定对象存储，或改用外部图片链接。",
      },
      501,
    );
  }

  let form: FormData;
  try {
    form = await c.req.formData();
  } catch {
    return c.json({ error: "无法解析上传的表单数据，请重新选择图片文件后再试。" }, 400);
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return c.json({ error: "未检测到上传的图片文件，请选择图片后再提交。" }, 400);
  }

  // Early size guard before allocating full ArrayBuffer
  if (file.size > MEDIA_SECURITY_LIMITS.maxFileSizeBytes) {
    await recordAdminAudit(c.env.DB, {
      action: "media.upload",
      category: "media",
      outcome: "blocked",
      actorIpHash,
      targetType: "media",
      summary: `拦截超出 10 MB 限制的图片上传（${file.name.slice(0, 64)}）`,
      details: {
        filename: sanitizeMediaFilename(file.name, "bin"),
        sizeBytes: file.size,
        reason: "file_too_large",
      },
    });
    return c.json({ error: "图片文件超过 10 MB 大小限制，请压缩体积后再上传。" }, 413);
  }

  let bytes: Uint8Array;
  try {
    const arrayBuffer = await file.arrayBuffer();
    bytes = new Uint8Array(arrayBuffer);
  } catch {
    return c.json({ error: "读取上传文件字节流失败，请重试。" }, 400);
  }

  // Full binary signature, MIME parity, SVG strict sanitization, dimension & bomb check, SHA-256 digest
  const validation = await validateMediaUpload({
    bytes,
    filename: file.name,
    declaredMime: file.type,
  });

  if (
    !validation.valid ||
    !validation.finalBytes ||
    !validation.detectedMime ||
    !validation.extension ||
    !validation.sha256Hex ||
    !validation.sanitizedFilename
  ) {
    await recordAdminAudit(c.env.DB, {
      action: "media.upload",
      category: "media",
      outcome: "blocked",
      actorIpHash,
      targetType: "media",
      summary: validation.error || "拦截未通过安全校验的图片上传",
      details: {
        filename: sanitizeMediaFilename(file.name, "bin"),
        declaredMime: file.type.slice(0, 64),
        sizeBytes: validation.sizeBytes,
        width: validation.width,
        height: validation.height,
      },
    });
    return c.json(
      {
        error: validation.error || "该图片未通过安全校验，已拒绝上传，请更换标准格式图片后重试。",
      },
      400,
    );
  }

  // Site asset quota + SHA-256 content deduplication check
  const quotaCheck = await checkMediaQuotaAndDuplicate(c.env.DB, validation.sha256Hex, {
    maxAssets,
  });

  if (!quotaCheck.allowed) {
    await recordAdminAudit(c.env.DB, {
      action: "media.upload",
      category: "media",
      outcome: "blocked",
      actorIpHash,
      targetType: "media",
      summary: "媒体库配额已满，已阻止继续上传图片",
      details: {
        currentCount: quotaCheck.currentCount,
        maxAssets: quotaCheck.maxAssets,
        filename: validation.sanitizedFilename,
      },
    });
    return c.json(
      {
        error: quotaCheck.error || "当前站点媒体库已达容量上限，请先删除闲置图片后再上传。",
      },
      400,
    );
  }

  // Content-identical duplicate reuse: zero redundant R2 storage writes
  if (quotaCheck.duplicateAsset) {
    const dup = quotaCheck.duplicateAsset;
    const dupKey = dup.url.startsWith("/media/") ? dup.url.slice("/media/".length) : "";
    await recordAdminAudit(c.env.DB, {
      action: "media.upload",
      category: "media",
      outcome: "success",
      actorIpHash,
      targetType: "media",
      targetId: dup.assetId,
      summary: `检测到相同图片内容，已直接复用已有资源「${dup.name}」`,
      details: {
        deduplicated: true,
        reusedAssetId: dup.assetId,
        detectedMime: dup.detectedMime || validation.detectedMime,
        width: dup.width || validation.width,
        height: dup.height || validation.height,
        sha256Prefix: validation.sha256Hex.slice(0, 12),
      },
    });

    return c.json(
      {
        url: dup.url,
        key: dupKey,
        deduplicated: true,
        asset: {
          id: dup.assetId,
          url: dup.url,
          name: dup.name,
          mimeType: dup.detectedMime || validation.detectedMime,
          sizeBytes: validation.sizeBytes,
          source: "r2" as const,
        },
        integrity: {
          assetId: dup.assetId,
          sha256Hex: dup.sha256Hex,
          width: dup.width,
          height: dup.height,
          detectedMime: dup.detectedMime,
          sanitized: validation.sanitized,
        },
      },
      200,
    );
  }

  // Upload strictly verified / sanitized bytes to R2
  const key = `${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID()}.${validation.extension}`;
  try {
    await c.env.MEDIA.put(key, validation.finalBytes, {
      httpMetadata: {
        contentType: validation.detectedMime,
        cacheControl: "public, max-age=31536000, immutable",
      },
      customMetadata: {
        sha256: validation.sha256Hex,
        sanitized: validation.sanitized ? "1" : "0",
      },
    });
  } catch {
    await recordAdminAudit(c.env.DB, {
      action: "media.upload",
      category: "media",
      outcome: "failure",
      actorIpHash,
      targetType: "media",
      summary: `写入对象存储失败（${validation.sanitizedFilename}）`,
      details: { filename: validation.sanitizedFilename, sizeBytes: validation.sizeBytes },
    });
    return c.json({ error: "保存图片到存储空间时发生异常，请稍后重试。" }, 502);
  }

  const url = `/media/${key}`;
  const asset = await upsertMediaAsset(c.env.DB, {
    url,
    name: validation.sanitizedFilename.slice(0, 120),
    mimeType: validation.detectedMime,
    sizeBytes: validation.sizeBytes,
    source: "r2",
  });

  const integrity = await recordMediaIntegrity(c.env.DB, {
    assetId: asset.id,
    sha256Hex: validation.sha256Hex,
    width: validation.width,
    height: validation.height,
    detectedMime: validation.detectedMime,
    sanitized: validation.sanitized,
  });

  await recordAdminAudit(c.env.DB, {
    action: "media.upload",
    category: "media",
    outcome: "success",
    actorIpHash,
    targetType: "media",
    targetId: asset.id,
    summary: validation.sanitized
      ? `已安全净化并上传矢量图片「${asset.name}」`
      : `已校验并上传图片「${asset.name}」`,
    details: {
      deduplicated: false,
      filename: asset.name,
      detectedMime: validation.detectedMime,
      width: validation.width,
      height: validation.height,
      sizeBytes: validation.sizeBytes,
      sanitized: validation.sanitized,
      sha256Prefix: validation.sha256Hex.slice(0, 12),
    },
  });

  return c.json(
    {
      url,
      key,
      deduplicated: false,
      asset,
      integrity,
    },
    201,
  );
}

/**
 * Registers hardened media integrity listing and upload validation routes.
 */
export function registerHardenedMediaRoutes<TEnv extends SecurityRouteEnv>(
  app: Hono<{ Bindings: TEnv }>,
  deps?: HardenedMediaRoutesDeps<TEnv>,
): void {
  app.get("/api/admin/media/integrity", async (c) => {
    const [assets, integrityMap] = await Promise.all([
      listMediaAssets(c.env.DB),
      listMediaIntegrityMap(c.env.DB),
    ]);

    const items: MediaAssetWithIntegrity[] = assets.map((asset) => ({
      ...asset,
      integrity: integrityMap.get(asset.id) ?? null,
    }));

    return c.json({
      items,
      r2Enabled: Boolean(c.env.MEDIA),
      quota: {
        usedCount: assets.length,
        maxAssets: deps?.maxAssets ?? MEDIA_SECURITY_LIMITS.maxAssetsPerSite,
        maxFileSizeBytes: MEDIA_SECURITY_LIMITS.maxFileSizeBytes,
        maxSvgSizeBytes: MEDIA_SECURITY_LIMITS.maxSvgSizeBytes,
        maxWidthPx: MEDIA_SECURITY_LIMITS.maxWidthPx,
        maxHeightPx: MEDIA_SECURITY_LIMITS.maxHeightPx,
        maxTotalPixels: MEDIA_SECURITY_LIMITS.maxTotalPixels,
      },
    });
  });

  app.post("/api/admin/media/upload-hardened", (c) => handleHardenedMediaUpload(c, deps));

  if (deps?.mountPrimaryUploadRoute) {
    app.post("/api/admin/media", (c) => handleHardenedMediaUpload(c, deps));
  }
}
