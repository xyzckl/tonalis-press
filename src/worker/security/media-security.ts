/**
 * Tonalis Press — Server-Side Binary Image Inspector & Media Upload Security Engine
 * Performs magic-byte verification, binary header dimension parsing, decompression-bomb protection,
 * strict SVG sanitization, filename normalization, SHA-256 deduplication, and site quota enforcement.
 */
import type { MediaIntegrityMeta } from "../../shared/types";
import { extractSvgDimensions, inspectAndSanitizeSvg, SVG_MAX_BYTES } from "./svg-sanitizer";

export type DetectedImageFormat = "png" | "jpeg" | "gif" | "webp" | "avif" | "ico" | "svg";

export interface FormatSpec {
  readonly canonicalMime: string;
  readonly acceptedMimes: readonly string[];
  readonly canonicalExt: string;
  readonly extensions: readonly string[];
}

export const MEDIA_SECURITY_LIMITS = {
  maxFileSizeBytes: 10 * 1024 * 1024, // 10 MB
  maxSvgSizeBytes: SVG_MAX_BYTES, // 512 KB
  maxWidthPx: 8192,
  maxHeightPx: 8192,
  maxTotalPixels: 36_000_000, // 36 MP decompression bomb guard
  maxAssetsPerSite: 500,
  formats: {
    png: {
      canonicalMime: "image/png",
      acceptedMimes: ["image/png"],
      canonicalExt: "png",
      extensions: ["png"],
    },
    jpeg: {
      canonicalMime: "image/jpeg",
      acceptedMimes: ["image/jpeg", "image/jpg", "image/pjpeg"],
      canonicalExt: "jpg",
      extensions: ["jpg", "jpeg"],
    },
    gif: {
      canonicalMime: "image/gif",
      acceptedMimes: ["image/gif"],
      canonicalExt: "gif",
      extensions: ["gif"],
    },
    webp: {
      canonicalMime: "image/webp",
      acceptedMimes: ["image/webp"],
      canonicalExt: "webp",
      extensions: ["webp"],
    },
    avif: {
      canonicalMime: "image/avif",
      acceptedMimes: ["image/avif"],
      canonicalExt: "avif",
      extensions: ["avif"],
    },
    ico: {
      canonicalMime: "image/x-icon",
      acceptedMimes: ["image/x-icon", "image/vnd.microsoft.icon"],
      canonicalExt: "ico",
      extensions: ["ico"],
    },
    svg: {
      canonicalMime: "image/svg+xml",
      acceptedMimes: ["image/svg+xml"],
      canonicalExt: "svg",
      extensions: ["svg"],
    },
  } satisfies Record<DetectedImageFormat, FormatSpec>,
} as const;

export interface MediaUploadValidationInput {
  bytes: Uint8Array;
  filename: string;
  declaredMime?: string;
}

export interface MediaUploadValidationResult {
  valid: boolean;
  error?: string;
  format?: DetectedImageFormat;
  detectedMime?: string;
  extension?: string;
  sanitizedFilename?: string;
  width: number;
  height: number;
  sizeBytes: number;
  sha256Hex?: string;
  sanitized: boolean;
  finalBytes?: Uint8Array;
}

export interface MediaDuplicateMatch {
  assetId: string;
  url: string;
  name: string;
  sha256Hex: string;
  width: number;
  height: number;
  detectedMime: string;
}

export interface MediaQuotaAndDuplicateResult {
  allowed: boolean;
  currentCount: number;
  maxAssets: number;
  quotaExceeded: boolean;
  duplicateAsset: MediaDuplicateMatch | null;
  error?: string;
}

interface MediaIntegrityRow {
  asset_id: string;
  sha256_hex: string;
  width: number;
  height: number;
  detected_mime: string;
  sanitized: number;
  created_at: string;
}

const utf8Decoder = new TextDecoder("utf-8", { fatal: false });
const utf8Encoder = new TextEncoder();

function readAscii(bytes: Uint8Array, start: number, length: number): string {
  if (start < 0 || start + length > bytes.length) return "";
  let out = "";
  for (let i = start; i < start + length; i++) {
    out += String.fromCharCode(bytes[i] ?? 0);
  }
  return out;
}

function readUint16BE(bytes: Uint8Array, offset: number): number {
  return ((bytes[offset] ?? 0) << 8) | (bytes[offset + 1] ?? 0);
}

function readUint16LE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] ?? 0) | ((bytes[offset + 1] ?? 0) << 8);
}

function readUint24LE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] ?? 0) | ((bytes[offset + 1] ?? 0) << 8) | ((bytes[offset + 2] ?? 0) << 16);
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    (((bytes[offset] ?? 0) << 24) >>> 0) |
    ((bytes[offset + 1] ?? 0) << 16) |
    ((bytes[offset + 2] ?? 0) << 8) |
    (bytes[offset + 3] ?? 0)
  ) >>> 0;
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] ?? 0) |
    ((bytes[offset + 1] ?? 0) << 8) |
    ((bytes[offset + 2] ?? 0) << 16) |
    (((bytes[offset + 3] ?? 0) << 24) >>> 0)
  ) >>> 0;
}

/**
 * Inspects real magic-byte file signatures to detect the true image format.
 */
export function detectImageFormatFromBytes(bytes: Uint8Array): DetectedImageFormat | null {
  if (bytes.length < 4) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "png";
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "jpeg";
  }

  // GIF: GIF87a or GIF89a
  if (bytes.length >= 6) {
    const gifSig = readAscii(bytes, 0, 6);
    if (gifSig === "GIF87a" || gifSig === "GIF89a") {
      return "gif";
    }
  }

  // WebP: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    readAscii(bytes, 0, 4) === "RIFF" &&
    readAscii(bytes, 8, 4) === "WEBP"
  ) {
    return "webp";
  }

  // AVIF: ISO BMFF `ftyp` box with major or compatible brand `avif` / `avis`
  if (bytes.length >= 12 && readAscii(bytes, 4, 4) === "ftyp") {
    const boxSize = readUint32BE(bytes, 0);
    const majorBrand = readAscii(bytes, 8, 4);
    if (majorBrand === "avif" || majorBrand === "avis") {
      return "avif";
    }
    const scanEnd = Math.min(bytes.length, boxSize >= 16 ? boxSize : 64, 128);
    for (let offset = 16; offset + 4 <= scanEnd; offset += 4) {
      const brand = readAscii(bytes, offset, 4);
      if (brand === "avif" || brand === "avis") {
        return "avif";
      }
    }
  }

  // ICO: 00 00 01 00 + non-zero image count
  if (
    bytes.length >= 6 &&
    bytes[0] === 0x00 &&
    bytes[1] === 0x00 &&
    bytes[2] === 0x01 &&
    bytes[3] === 0x00 &&
    readUint16LE(bytes, 4) >= 1
  ) {
    return "ico";
  }

  // UTF-8 SVG: disallow binary null bytes in header prefix, inspect text for <svg
  const sampleLen = Math.min(bytes.length, 4096);
  for (let i = 0; i < sampleLen; i++) {
    if (bytes[i] === 0x00) return null;
  }
  const prefix = utf8Decoder.decode(bytes.subarray(0, sampleLen)).replace(/^\uFEFF/, "").trimStart();
  if (/^<\s*(?:[a-z0-9_-]+:)?svg\b/i.test(prefix)) {
    return "svg";
  }
  if (/^(?:<\?xml\b|<!--|<!DOCTYPE\b)/i.test(prefix)) {
    const fullScanLen = Math.min(bytes.length, 16384);
    const head = utf8Decoder.decode(bytes.subarray(0, fullScanLen)).replace(/^\uFEFF/, "");
    if (/<\s*(?:[a-z0-9_-]+:)?svg\b/i.test(head)) {
      return "svg";
    }
  }

  return null;
}

function parsePngDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 24 || readAscii(bytes, 12, 4) !== "IHDR") return null;
  const width = readUint32BE(bytes, 16);
  const height = readUint32BE(bytes, 20);
  if (width <= 0 || height <= 0) return null;
  return { width, height };
}

function parseGifDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 10) return null;
  const width = readUint16LE(bytes, 6);
  const height = readUint16LE(bytes, 8);
  if (width <= 0 || height <= 0) return null;
  return { width, height };
}

function isJpegSofMarker(marker: number): boolean {
  return (
    marker === 0xc0 ||
    marker === 0xc1 ||
    marker === 0xc2 ||
    marker === 0xc3 ||
    marker === 0xc5 ||
    marker === 0xc6 ||
    marker === 0xc7 ||
    marker === 0xc9 ||
    marker === 0xca ||
    marker === 0xcb ||
    marker === 0xcd ||
    marker === 0xce ||
    marker === 0xcf
  );
}

function parseJpegDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let offset = 2;

  while (offset + 1 < bytes.length) {
    // Advance to next marker prefix 0xFF
    while (offset < bytes.length && bytes[offset] !== 0xff) {
      offset++;
    }
    while (offset < bytes.length && bytes[offset] === 0xff) {
      offset++;
    }
    if (offset >= bytes.length) break;

    const marker = bytes[offset] ?? 0;
    offset++;

    // End of image or start of scan
    if (marker === 0xd9 || marker === 0xda) break;

    // Standalone markers without payload length
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      continue;
    }

    if (offset + 2 > bytes.length) break;
    const segmentLength = readUint16BE(bytes, offset);
    if (segmentLength < 2 || offset + segmentLength > bytes.length) break;

    if (isJpegSofMarker(marker)) {
      if (segmentLength < 7 || offset + 7 > bytes.length) return null;
      const height = readUint16BE(bytes, offset + 3);
      const width = readUint16BE(bytes, offset + 5);
      if (width <= 0 || height <= 0) return null;
      return { width, height };
    }

    offset += segmentLength;
  }

  return null;
}

function parseWebpDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 24) return null;
  const chunkFourCc = readAscii(bytes, 12, 4);

  if (chunkFourCc === "VP8 ") {
    if (bytes.length < 30) return null;
    // Keyframe start code 9D 01 2A at byte 23..25
    if (bytes[23] !== 0x9d || bytes[24] !== 0x01 || bytes[25] !== 0x2a) return null;
    const width = readUint16LE(bytes, 26) & 0x3fff;
    const height = readUint16LE(bytes, 28) & 0x3fff;
    if (width <= 0 || height <= 0) return null;
    return { width, height };
  }

  if (chunkFourCc === "VP8L") {
    if (bytes.length < 25 || bytes[20] !== 0x2f) return null;
    const bits = readUint32LE(bytes, 21);
    const width = (bits & 0x3fff) + 1;
    const height = ((bits >>> 14) & 0x3fff) + 1;
    if (width <= 0 || height <= 0) return null;
    return { width, height };
  }

  if (chunkFourCc === "VP8X") {
    if (bytes.length < 30) return null;
    const width = readUint24LE(bytes, 24) + 1;
    const height = readUint24LE(bytes, 27) + 1;
    if (width <= 0 || height <= 0) return null;
    return { width, height };
  }

  return null;
}

function parseIcoDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 22) return null;
  const count = Math.min(readUint16LE(bytes, 4), 64);
  if (count <= 0) return null;

  let maxW = 0;
  let maxH = 0;
  for (let i = 0; i < count; i++) {
    const entryOffset = 6 + i * 16;
    if (entryOffset + 16 > bytes.length) break;
    const rawW = bytes[entryOffset] ?? 0;
    const rawH = bytes[entryOffset + 1] ?? 0;
    const w = rawW === 0 ? 256 : rawW;
    const h = rawH === 0 ? 256 : rawH;
    if (w * h > maxW * maxH) {
      maxW = w;
      maxH = h;
    }
  }

  if (maxW <= 0 || maxH <= 0) return null;
  return { width: maxW, height: maxH };
}

function findIsoBox(
  bytes: Uint8Array,
  start: number,
  end: number,
  targetType: string,
): { headerEnd: number; boxEnd: number } | null {
  let offset = start;
  const bound = Math.min(end, bytes.length);

  while (offset + 8 <= bound) {
    let size = readUint32BE(bytes, offset);
    const type = readAscii(bytes, offset + 4, 4);
    let headerLen = 8;

    if (size === 0) {
      size = bound - offset;
    } else if (size === 1) {
      if (offset + 16 > bound) break;
      const high = readUint32BE(bytes, offset + 8);
      const low = readUint32BE(bytes, offset + 12);
      if (high > 0) break; // Files > 4GB unsupported
      size = low;
      headerLen = 16;
    }

    if (size < headerLen || offset + size > bound) break;

    if (type === targetType) {
      return { headerEnd: offset + headerLen, boxEnd: offset + size };
    }

    offset += size;
  }

  return null;
}

function parseAvifDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  const meta = findIsoBox(bytes, 0, bytes.length, "meta");
  if (!meta || meta.headerEnd + 4 > meta.boxEnd) return null;
  // `meta` is a FullBox (4 bytes version + flags)
  const iprp = findIsoBox(bytes, meta.headerEnd + 4, meta.boxEnd, "iprp");
  if (!iprp) return null;
  const ipco = findIsoBox(bytes, iprp.headerEnd, iprp.boxEnd, "ipco");
  if (!ipco) return null;
  const ispe = findIsoBox(bytes, ipco.headerEnd, ipco.boxEnd, "ispe");
  if (!ispe || ispe.headerEnd + 12 > ispe.boxEnd) return null;

  // `ispe` FullBox: 4 bytes version+flags, 4 bytes width, 4 bytes height
  const width = readUint32BE(bytes, ispe.headerEnd + 4);
  const height = readUint32BE(bytes, ispe.headerEnd + 8);
  if (width <= 0 || height <= 0) return null;
  return { width, height };
}

/**
 * Parses actual image width and height directly from binary headers or SVG attributes.
 */
export function parseImageDimensions(
  bytes: Uint8Array,
  format: DetectedImageFormat,
): { width: number; height: number } | null {
  switch (format) {
    case "png":
      return parsePngDimensions(bytes);
    case "gif":
      return parseGifDimensions(bytes);
    case "jpeg":
      return parseJpegDimensions(bytes);
    case "webp":
      return parseWebpDimensions(bytes);
    case "ico":
      return parseIcoDimensions(bytes);
    case "avif":
      return parseAvifDimensions(bytes);
    case "svg": {
      const dims = extractSvgDimensions(utf8Decoder.decode(bytes));
      return dims.width > 0 && dims.height > 0 ? dims : null;
    }
  }
}

/**
 * Strips path traversal segments, control characters, bidi overrides, and unsafe punctuation
 * to produce a clean, readable filename with the verified extension.
 */
export function sanitizeMediaFilename(rawName: string, resolvedExt: string): string {
  const cleanExt = resolvedExt.toLowerCase().replace(/[^a-z0-9]/g, "") || "webp";
  const cleaned = rawName
    .replace(/[\u0000-\u001F\u007F\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, "")
    .replace(/\\/g, "/");

  const basename = cleaned.split("/").pop() ?? "";
  const withoutLeadingDots = basename.replace(/^\.+/, "");
  const dotIndex = withoutLeadingDots.lastIndexOf(".");
  const rawStem = dotIndex > 0 ? withoutLeadingDots.slice(0, dotIndex) : withoutLeadingDots;

  const safeStem = rawStem
    .replace(/[<>:"/\\|?*#%&+;=@`~^$!{}[\]()]/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-_.]+|[-_.]+$/g, "")
    .slice(0, 64);

  return `${safeStem || "image"}.${cleanExt}`;
}

/**
 * Computes lowercase SHA-256 hex digest using Web Crypto for content deduplication.
 */
export async function computeSha256Hex(bytes: Uint8Array | ArrayBuffer): Promise<string> {
  let buffer: ArrayBuffer;
  if (bytes instanceof ArrayBuffer) {
    buffer = bytes;
  } else {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    buffer = copy.buffer;
  }
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  const view = new Uint8Array(digest);
  let hex = "";
  for (let i = 0; i < view.length; i++) {
    hex += (view[i] ?? 0).toString(16).padStart(2, "0");
  }
  return hex;
}

/**
 * Executes the full media upload validation pipeline:
 * file size -> magic-byte format detection -> MIME match -> SVG strict inspection ->
 * binary dimension & decompression-bomb guard -> filename sanitization -> SHA-256 digest.
 */
export async function validateMediaUpload(
  input: MediaUploadValidationInput,
): Promise<MediaUploadValidationResult> {
  const bytes = input.bytes;
  const sizeBytes = bytes.byteLength;

  if (sizeBytes === 0) {
    return {
      valid: false,
      error: "上传的文件为空，请重新选择有效的图片文件。",
      width: 0,
      height: 0,
      sizeBytes: 0,
      sanitized: false,
    };
  }

  if (sizeBytes > MEDIA_SECURITY_LIMITS.maxFileSizeBytes) {
    return {
      valid: false,
      error: "图片文件超过 10 MB 大小限制，请压缩体积后再上传。",
      width: 0,
      height: 0,
      sizeBytes,
      sanitized: false,
    };
  }

  const format = detectImageFormatFromBytes(bytes);
  if (!format) {
    return {
      valid: false,
      error: "无法识别该图片的文件格式，目前仅支持 PNG、JPEG、WebP、GIF、AVIF、ICO 和 SVG 图片，请更换文件后重试。",
      width: 0,
      height: 0,
      sizeBytes,
      sanitized: false,
    };
  }

  const spec = MEDIA_SECURITY_LIMITS.formats[format];
  const declared = (input.declaredMime ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
  if (declared && declared !== "application/octet-stream") {
    const allowedMimes: readonly string[] = spec.acceptedMimes;
    if (!allowedMimes.includes(declared)) {
      return {
        valid: false,
        error: "文件扩展类型与实际图片内容不一致，为防止伪装文件上传已拦截，请重新导出标准图片格式。",
        width: 0,
        height: 0,
        sizeBytes,
        sanitized: false,
      };
    }
  }

  let finalBytes: Uint8Array = bytes;
  let width = 0;
  let height = 0;
  let sanitized = false;

  if (format === "svg") {
    if (sizeBytes > MEDIA_SECURITY_LIMITS.maxSvgSizeBytes) {
      return {
        valid: false,
        error: "矢量图文件超过 512 KB 限制，请精简后再上传。",
        width: 0,
        height: 0,
        sizeBytes,
        sanitized: false,
      };
    }
    const rawSvg = utf8Decoder.decode(bytes);
    const svgCheck = inspectAndSanitizeSvg(rawSvg);
    if (!svgCheck.safe) {
      return {
        valid: false,
        error: svgCheck.blockedReasons[0] ?? "矢量图包含不安全内容，已拒绝上传，请清理后重试。",
        width: svgCheck.width,
        height: svgCheck.height,
        sizeBytes,
        sanitized: false,
      };
    }
    finalBytes = utf8Encoder.encode(svgCheck.sanitizedSvg);
    width = svgCheck.width;
    height = svgCheck.height;
    sanitized = true;
  } else {
    const dims = parseImageDimensions(bytes, format);
    if (dims) {
      width = dims.width;
      height = dims.height;
    } else if (format !== "avif") {
      return {
        valid: false,
        error: "图片文件头已损坏或缺少尺寸信息，请重新保存图片后再上传。",
        width: 0,
        height: 0,
        sizeBytes,
        sanitized: false,
      };
    }
  }

  if (width > MEDIA_SECURITY_LIMITS.maxWidthPx || height > MEDIA_SECURITY_LIMITS.maxHeightPx) {
    return {
      valid: false,
      error: `图片尺寸（${width} × ${height}）超过单边 ${MEDIA_SECURITY_LIMITS.maxWidthPx} 像素上限，请缩小尺寸后重新上传。`,
      width,
      height,
      sizeBytes: finalBytes.byteLength,
      sanitized,
    };
  }

  if (width > 0 && height > 0 && width * height > MEDIA_SECURITY_LIMITS.maxTotalPixels) {
    return {
      valid: false,
      error: "图片总像素超过 3600 万安全上限，请适当降低分辨率后重新上传。",
      width,
      height,
      sizeBytes: finalBytes.byteLength,
      sanitized,
    };
  }

  const sanitizedFilename = sanitizeMediaFilename(input.filename || "image", spec.canonicalExt);
  const sha256Hex = await computeSha256Hex(finalBytes);

  return {
    valid: true,
    format,
    detectedMime: spec.canonicalMime,
    extension: spec.canonicalExt,
    sanitizedFilename,
    width,
    height,
    sizeBytes: finalBytes.byteLength,
    sha256Hex,
    sanitized,
    finalBytes,
  };
}

/**
 * Checks site asset quota and looks up existing identical files via SHA-256 integrity index
 * to prevent duplicate storage waste.
 */
export async function checkMediaQuotaAndDuplicate(
  db: D1Database,
  sha256Hex: string,
  options: { maxAssets?: number } = {},
): Promise<MediaQuotaAndDuplicateResult> {
  const maxAssets = Math.max(1, Math.floor(options.maxAssets ?? MEDIA_SECURITY_LIMITS.maxAssetsPerSite));
  let currentCount = 0;
  let duplicateAsset: MediaDuplicateMatch | null = null;

  try {
    const countRow = await db
      .prepare("SELECT COUNT(*) AS cnt FROM media_library")
      .first<{ cnt: number }>();
    currentCount = Number(countRow?.cnt ?? 0);
  } catch {
    currentCount = 0;
  }

  if (sha256Hex) {
    try {
      const dupRow = await db
        .prepare(
          `SELECT mi.asset_id, mi.sha256_hex, mi.width, mi.height, mi.detected_mime,
                  ml.url, ml.name
           FROM media_integrity mi
           INNER JOIN media_library ml ON ml.id = mi.asset_id
           WHERE mi.sha256_hex = ?
           LIMIT 1`,
        )
        .bind(sha256Hex)
        .first<{
          asset_id: string;
          sha256_hex: string;
          width: number;
          height: number;
          detected_mime: string;
          url: string;
          name: string;
        }>();

      if (dupRow) {
        duplicateAsset = {
          assetId: dupRow.asset_id,
          url: dupRow.url,
          name: dupRow.name,
          sha256Hex: dupRow.sha256_hex,
          width: Number(dupRow.width ?? 0),
          height: Number(dupRow.height ?? 0),
          detectedMime: dupRow.detected_mime ?? "",
        };
      }
    } catch {
      duplicateAsset = null;
    }
  }

  const quotaExceeded = !duplicateAsset && currentCount >= maxAssets;
  if (quotaExceeded) {
    return {
      allowed: false,
      currentCount,
      maxAssets,
      quotaExceeded: true,
      duplicateAsset: null,
      error: `当前站点媒体库已达到 ${maxAssets} 个资源上限，请先删除不再使用的旧图片后再上传。`,
    };
  }

  return {
    allowed: true,
    currentCount,
    maxAssets,
    quotaExceeded: false,
    duplicateAsset,
  };
}

/**
 * Persists media integrity metadata into `media_integrity`.
 * Gracefully returns `null` if migration 0005 has not been applied yet.
 */
export async function recordMediaIntegrity(
  db: D1Database,
  meta: Omit<MediaIntegrityMeta, "createdAt"> & { createdAt?: string },
): Promise<MediaIntegrityMeta | null> {
  const createdAt = meta.createdAt || new Date().toISOString();
  try {
    await db
      .prepare(
        `INSERT INTO media_integrity (
          asset_id, sha256_hex, width, height, detected_mime, sanitized, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(asset_id) DO UPDATE SET
          sha256_hex = excluded.sha256_hex,
          width = excluded.width,
          height = excluded.height,
          detected_mime = excluded.detected_mime,
          sanitized = excluded.sanitized`,
      )
      .bind(
        meta.assetId,
        meta.sha256Hex,
        Math.max(0, Math.floor(meta.width)),
        Math.max(0, Math.floor(meta.height)),
        meta.detectedMime,
        meta.sanitized ? 1 : 0,
        createdAt,
      )
      .run();

    return {
      assetId: meta.assetId,
      sha256Hex: meta.sha256Hex,
      width: Math.max(0, Math.floor(meta.width)),
      height: Math.max(0, Math.floor(meta.height)),
      detectedMime: meta.detectedMime,
      sanitized: Boolean(meta.sanitized),
      createdAt,
    };
  } catch {
    return null;
  }
}

/**
 * Loads media integrity metadata indexed by `assetId`.
 * Returns an empty map gracefully when migration 0005 has not been applied yet.
 */
export async function listMediaIntegrityMap(db: D1Database): Promise<Map<string, MediaIntegrityMeta>> {
  const map = new Map<string, MediaIntegrityMeta>();
  try {
    const res = await db
      .prepare(
        `SELECT asset_id, sha256_hex, width, height, detected_mime, sanitized, created_at
         FROM media_integrity`,
      )
      .all<MediaIntegrityRow>();
    for (const row of res.results ?? []) {
      map.set(row.asset_id, {
        assetId: row.asset_id,
        sha256Hex: row.sha256_hex,
        width: Number(row.width ?? 0),
        height: Number(row.height ?? 0),
        detectedMime: row.detected_mime ?? "",
        sanitized: row.sanitized === 1,
        createdAt: row.created_at,
      });
    }
  } catch {
    // Graceful empty fallback before migration 0005
  }
  return map;
}
