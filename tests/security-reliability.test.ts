import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
// @ts-expect-error Node 22 built-in experimental sqlite module
import { DatabaseSync } from "node:sqlite";
import worker, { type AppEnv } from "../src/worker/index";
import {
  REDACTED_PLACEHOLDER,
  checkDeclaredContentLength,
  classifySecurityEvent,
  computeExportSha256Hex,
  containsSecretLeak,
  detectImageFormatFromBytes,
  dryRunBackupImport,
  evaluatePasswordPolicy,
  evaluateSecurityPosture,
  executeSafeBackupImport,
  hashAuditActorIp,
  inspectAndSanitizeSvg,
  inspectParsedJsonSafety,
  inspectPathHygiene,
  isSafeRegexPattern,
  isSameOriginSafe,
  parseImageDimensions,
  parseSafeJsonPayload,
  pruneAdminAuditLogs,
  queryAdminAuditLogs,
  recordAdminAudit,
  redactSensitiveValue,
  redactUrlCredentials,
  renderSafeMarkdownArchive,
  repairSafeIntegrityIssues,
  runDatabaseIntegrityCheck,
  sanitizeAuditDetails,
  sanitizeExportBundle,
  sanitizeMediaFilename,
  scanSiteContentSafety,
  validateBackupBundle,
  validateMediaUpload,
} from "../src/worker/security/index";
import {
  buildRedactedSecurityReport,
  sanitizeSecurityReportText,
} from "../src/admin/security/security-report-export";
import { DEFAULT_SITE_SETTINGS, type PageRecord, type RedirectRule, type SiteExportBundle } from "../src/shared/types";

function createSqliteD1(): D1Database {
  const sqlite = new DatabaseSync(":memory:");
  const migrationsDir = resolve(process.cwd(), "migrations");
  const files = readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of files) {
    sqlite.exec(readFileSync(join(migrationsDir, file), "utf8"));
  }

  const makeStmt = (sql: string, params: unknown[] = []): D1PreparedStatement => ({
    bind(...values: unknown[]) {
      return makeStmt(sql, values);
    },
    async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
      const row = sqlite.prepare(sql).get(...(params as never[])) as Record<string, unknown> | undefined;
      if (!row) return null;
      if (colName) return (row[colName] as T) ?? null;
      return row as T;
    },
    async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
      const results = sqlite.prepare(sql).all(...(params as never[])) as T[];
      return {
        results,
        success: true,
        meta: {
          duration: 0,
          size_after: 0,
          rows_read: results.length,
          rows_written: 0,
          last_row_id: 0,
          changed_db: false,
          changes: 0,
        },
      };
    },
    async run<T = Record<string, unknown>>(): Promise<D1Result<T>> {
      const info = sqlite.prepare(sql).run(...(params as never[]));
      return {
        results: [] as T[],
        success: true,
        meta: {
          duration: 0,
          size_after: 0,
          rows_read: 0,
          rows_written: Number(info.changes ?? 0),
          last_row_id: Number(info.lastInsertRowid ?? 0),
          changed_db: Number(info.changes ?? 0) > 0,
          changes: Number(info.changes ?? 0),
        },
      };
    },
    raw: (async <T = unknown[]>(): Promise<T[]> => {
      const rows = sqlite.prepare(sql).all(...(params as never[])) as Record<string, unknown>[];
      return rows.map((r) => Object.values(r)) as T[];
    }) as D1PreparedStatement["raw"],
  });

  return {
    prepare(query: string) {
      return makeStmt(query);
    },
    async exec(query: string) {
      sqlite.exec(query);
      return { count: 1, duration: 0 };
    },
    async batch<T = unknown>(stmts: D1PreparedStatement[]): Promise<D1Result<T>[]> {
      const out: D1Result<T>[] = [];
      for (const s of stmts) out.push(await s.all<T>());
      return out;
    },
    withSession() {
      throw new Error("not implemented");
    },
    async dump() {
      return new ArrayBuffer(0);
    },
  } as unknown as D1Database;
}

function makeFakePngBytes(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(32);
  // PNG signature
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  // IHDR chunk length (13) + type "IHDR"
  bytes.set([0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52], 8);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width, false);
  view.setUint32(20, height, false);
  return bytes;
}

describe("Phase 7 Enterprise Security & Data Reliability", () => {
  describe("Secret Redaction & Audit Trail", () => {
    it("deeply redacts passwords, tokens, bearer headers, and credential URLs", () => {
      const dirty = {
        action: "settings.save",
        adminPassword: "TopSecretPassword123!",
        sessionToken: "eyJhbGciOiJIUzI1NiJ9.abcdef.signature",
        nested: {
          webhookUrl: "https://user:s3cr3tPass@hooks.example.com/notify?token=abcdef1234567890",
          authorization: "Bearer sk-1234567890abcdef1234567890",
        },
        safeTitle: "正常站点标题",
      };

      const cleaned = sanitizeAuditDetails(dirty) as Record<string, unknown>;
      const serialized = JSON.stringify(cleaned);
      expect(serialized).not.toContain("TopSecretPassword123!");
      expect(serialized).not.toContain("s3cr3tPass");
      expect(serialized).not.toContain("sk-1234567890");
      expect(serialized).toContain(REDACTED_PLACEHOLDER);
      expect(cleaned.safeTitle).toBe("正常站点标题");

      const safeUrl = redactUrlCredentials("https://alice:hunter2@cdn.example.com/img.png?api_key=xyz987654321");
      expect(safeUrl).not.toContain("hunter2");
      expect(safeUrl).not.toContain("xyz987654321");
      expect(containsSecretLeak("Authorization: Bearer sk-live-9876543210abcdef")).toBe(true);
      expect(redactSensitiveValue({ secret: "my-secret" })).toEqual({ secret: REDACTED_PLACEHOLDER });
    });

    it("hashes actor IPs irreversibly with salt, records queryable audit logs, and prunes overflow", async () => {
      const db = createSqliteD1();
      const req = new Request("https://site.example/api/admin/pages", {
        headers: { "CF-Connecting-IP": "198.51.100.42" },
      });
      const hashA = await hashAuditActorIp(req, "signing-salt-alpha-123456");
      const hashB = await hashAuditActorIp(req, "signing-salt-beta-654321");
      expect(hashA).not.toContain("198.51.100.42");
      expect(hashA).not.toBe(hashB);
      expect(hashA.length).toBeGreaterThanOrEqual(16);

      await recordAdminAudit(db, {
        action: "auth.login",
        category: "auth",
        outcome: "success",
        actorIpHash: hashA,
        summary: "管理员成功登录",
        details: { password: "should-never-appear-in-db" },
      });
      await recordAdminAudit(db, {
        action: "page.update",
        category: "page",
        outcome: "success",
        actorIpHash: hashA,
        targetType: "page",
        targetId: "p-home",
        summary: "更新首页内容",
        createdAt: "2020-01-01T00:00:00.000Z",
      });

      const all = await queryAdminAuditLogs(db, { limit: 20 });
      expect(all.total).toBe(2);
      expect(JSON.stringify(all.items)).not.toContain("should-never-appear-in-db");

      const authOnly = await queryAdminAuditLogs(db, { category: "auth" });
      expect(authOnly.items).toHaveLength(1);
      expect(authOnly.items[0]?.action).toBe("auth.login");

      const pruned = await pruneAdminAuditLogs(db, { retentionDays: 90 });
      expect(pruned.deletedExpired).toBe(1);
    });
  });

  describe("Binary Media Inspection, Decompression-Bomb Guard & SVG Sanitizer", () => {
    it("identifies binary magic bytes, parses PNG dimensions, and blocks disguised MIME or 36MP bombs", async () => {
      const okPng = makeFakePngBytes(1200, 630);
      expect(detectImageFormatFromBytes(okPng)).toBe("png");
      expect(parseImageDimensions(okPng, "png")).toEqual({ width: 1200, height: 630 });

      const okResult = await validateMediaUpload({
        bytes: okPng,
        declaredMime: "image/png",
        filename: "../evil/path/Hero Banner (1).png",
      });
      expect(okResult.valid).toBe(true);
      expect(okResult.sanitizedFilename).not.toContain("..");
      expect(okResult.sha256Hex?.length).toBe(64);

      // Disguised HTML pretending to be PNG
      const fakeHtml = new TextEncoder().encode("<html><script>alert(1)</script></html>");
      const fakeResult = await validateMediaUpload({
        bytes: fakeHtml,
        declaredMime: "image/png",
        filename: "fake.png",
      });
      expect(fakeResult.valid).toBe(false);

      // Decompression bomb: 12000 x 12000 = 144 MP (> 36 MP limit)
      const bombPng = makeFakePngBytes(12000, 12000);
      const bombResult = await validateMediaUpload({
        bytes: bombPng,
        declaredMime: "image/png",
        filename: "bomb.png",
      });
      expect(bombResult.valid).toBe(false);
      expect(sanitizeMediaFilename("../../etc/passwd.png", "png")).not.toContain("..");
    });

    it("rejects malicious SVG vectors (script, onload, foreignObject, XXE) and preserves safe SVG", () => {
      const xssSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><script>alert(1)</script><circle cx="50" cy="50" r="40" onload="evil()"/></svg>`;
      const xssRes = inspectAndSanitizeSvg(xssSvg);
      expect(xssRes.safe).toBe(false);

      const xxeSvg = `<?xml version="1.0"?><!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><svg xmlns="http://www.w3.org/2000/svg">&xxe;</svg>`;
      expect(inspectAndSanitizeSvg(xxeSvg).safe).toBe(false);

      const cleanSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><rect x="10" y="10" width="100" height="100" rx="20" fill="currentColor"/></svg>`;
      const cleanRes = inspectAndSanitizeSvg(cleanSvg);
      expect(cleanRes.safe).toBe(true);
      expect(cleanRes.sanitizedSvg).toContain("<rect");
      expect(cleanRes.width).toBe(120);
    });
  });

  describe("Request Hygiene, Prototype Pollution & Path Traversal Guard", () => {
    it("blocks prototype pollution, deeply nested JSON DoS, oversized payloads, and path traversal", () => {
      const protoPayload = JSON.parse('{"title":"ok","__proto__":{"polluted":true}}');
      expect(inspectParsedJsonSafety(protoPayload).ok).toBe(false);

      // Build 25-level deep object
      let deep: Record<string, unknown> = { leaf: true };
      for (let i = 0; i < 25; i++) deep = { nested: deep };
      const depthRes = inspectParsedJsonSafety(deep, { maxJsonDepth: 16 });
      expect(depthRes.ok).toBe(false);
      expect(depthRes.code).toBe("depth_exceeded");

      const bigRes = parseSafeJsonPayload("a".repeat(200), { maxBytes: 100 });
      expect(bigRes.ok).toBe(false);
      if (!bigRes.ok) expect(bigRes.status).toBe(413);

      expect(inspectPathHygiene("/api/admin/pages").safe).toBe(true);
      expect(inspectPathHygiene("/api/../../etc/passwd").safe).toBe(false);
      expect(inspectPathHygiene("/%2e%2e/secret").safe).toBe(false);
      expect(inspectPathHygiene("/bad\\path").safe).toBe(false);

      const oversizedReq = new Request("https://site.example/api/admin/pages", {
        method: "POST",
        headers: { "Content-Length": "5000000" },
      });
      expect(checkDeclaredContentLength(oversizedReq, 1_500_000).ok).toBe(false);
      expect(isSameOriginSafe("https://site.example/api", "https://site.example")).toBe(true);
      expect(isSameOriginSafe("https://site.example/api", "https://evil.example")).toBe(false);
      expect(classifySecurityEvent("auth.login", "blocked").severity).toBe("critical");
    });
  });

  describe("Backup Validation, ReDoS Guard, Dry-Run Diff, Rollback & Export Sanitization", () => {
    it("rejects catastrophic backtracking regexes and validates backup schemas strictly", () => {
      expect(isSafeRegexPattern("^Mozilla/5\\.0$").safe).toBe(true);
      expect(isSafeRegexPattern("(a+)+$").safe).toBe(false);
      expect(isSafeRegexPattern("([a-z]+)*x").safe).toBe(false);

      const invalidBundle = {
        version: "1.0",
        pages: [{ id: "bad", slug: "admin", title: "Hijack", pageType: "page", blocks: [] }],
        accessRules: [
          {
            id: "r1",
            name: "ReDoS",
            enabled: true,
            matchTarget: "user_agent",
            matchMode: "regex",
            pattern: "(a+)+$",
            action: "status_403",
            actionValue: "",
            priority: 10,
          },
        ],
      };
      const val = validateBackupBundle(invalidBundle);
      expect(val.valid).toBe(false);
      expect(val.issues.some((i) => i.severity === "error")).toBe(true);
    });

    it("computes accurate Dry-Run diff, executes safe restore, and strips password hashes on export", async () => {
      const db = createSqliteD1();
      const validBundle: SiteExportBundle = {
        version: "1.0",
        engine: "Tonalis Press",
        exportedAt: "2026-12-29T00:00:00.000Z",
        settings: { ...DEFAULT_SITE_SETTINGS, siteName: "Restored Studio", initialized: true },
        pages: [
          {
            id: "page-home",
            slug: "home",
            pageType: "home",
            title: "Restored Home",
            excerpt: "Welcome",
            coverUrl: "",
            blocks: [],
            seoTitle: "",
            seoDescription: "",
            ogImage: "",
            noindex: false,
            status: "published",
            sortOrder: 0,
            publishedAt: "2026-12-29T00:00:00.000Z",
            updatedAt: "2026-12-29T00:00:00.000Z",
          },
        ],
        taxonomies: [{ id: "t-1", slug: "guides", name: "指南", description: "" }],
        redirects: [],
        verificationFiles: [],
        accessRules: [],
        errorPages: [],
      };

      const dry = await dryRunBackupImport(db, validBundle, "merge");
      expect(dry.valid).toBe(true);
      expect(dry.totals.add).toBeGreaterThanOrEqual(2);

      const restored = await executeSafeBackupImport(db, validBundle, "merge");
      expect(restored.ok).toBe(true);
      expect(restored.applied?.pages).toBe(1);

      const bundleWithSecret = {
        ...validBundle,
        pages: [
          {
            ...validBundle.pages[0]!,
            passwordHash: "pbkdf2$supersecret$hash",
          } as unknown as PageRecord,
        ],
      };
      const sanitized = await sanitizeExportBundle(bundleWithSecret);
      const sanitizedJson = JSON.stringify(sanitized.bundle, null, 2);
      expect(sanitizedJson).not.toContain("pbkdf2$supersecret$hash");
      expect(sanitized.sha256Hex).toBe(await computeExportSha256Hex(sanitizedJson));

      const mdArchive = await renderSafeMarkdownArchive(bundleWithSecret);
      expect(mdArchive.markdown).toContain("Restored Home");
      expect(mdArchive.sha256Hex.length).toBe(64);
    });
  });

  describe("Content Safety Scanner, DB Integrity, Posture & Redacted Report Export", () => {
    it("detects inline XSS, credential leaks, and redirect cycles", () => {
      const riskyPage: PageRecord = {
        id: "p-risk",
        slug: "risky-post",
        pageType: "post",
        title: "Risky Post",
        excerpt: "",
        coverUrl: "",
        blocks: [
          {
            id: "b1",
            type: "markdown",
            visible: true,
            showToc: false,
            content: 'Test <script>alert(1)</script> and token: Bearer sk-1234567890abcdef1234567890',
          },
          {
            id: "b2",
            type: "cta_banner",
            visible: true,
            title: "Click",
            description: "Risky CTA",
            align: "center",
            tone: "primary",
            primaryCta: { label: "Bad", href: "javascript:alert(1)" },
          },
        ],
        seoTitle: "",
        seoDescription: "",
        ogImage: "",
        noindex: false,
        status: "published",
        sortOrder: 1,
        publishedAt: null,
        updatedAt: "2026-12-29T00:00:00.000Z",
      };
      const cyclicRedirects: RedirectRule[] = [
        { id: "rd1", fromPath: "/a", toPath: "/b", statusCode: 301, enabled: true, createdAt: "2026-12-29T00:00:00.000Z" },
        { id: "rd2", fromPath: "/b", toPath: "/a", statusCode: 301, enabled: true, createdAt: "2026-12-29T00:00:00.000Z" },
      ];

      const report = scanSiteContentSafety([riskyPage], DEFAULT_SITE_SETTINGS, cyclicRedirects);
      expect(report.criticalCount).toBeGreaterThanOrEqual(2);
      expect(report.findings.some((f) => f.category === "xss" || f.category === "unsafe_url")).toBe(true);
      expect(report.findings.some((f) => f.category === "redirect_issue")).toBe(true);
    });

    it("runs DB integrity check, safely cleans orphans, and exports zero-secret posture report", async () => {
      const db = createSqliteD1();
      // Temporarily disable FK checks to simulate legacy/corrupted orphan rows on existing databases
      await db.exec("PRAGMA foreign_keys = OFF;");
      await db
        .prepare(
          "INSERT INTO page_revisions (id, page_id, title, blocks_json, created_at) VALUES (?, ?, ?, ?, ?)",
        )
        .bind("rev-orphan", "missing-page-id", "Ghost", "[]", "2026-12-29T00:00:00.000Z")
        .run();
      await db.exec("PRAGMA foreign_keys = ON;");

      const before = await runDatabaseIntegrityCheck(db);
      expect(before.orphanCounts.pageRevisions).toBe(1);

      const repaired = await repairSafeIntegrityIssues(db);
      expect(repaired.ok).toBe(true);
      expect(repaired.cleanedOrphans.total).toBeGreaterThanOrEqual(1);
      expect(repaired.postReport.orphanCounts.pageRevisions).toBe(0);

      const posture = await evaluateSecurityPosture(
        db,
        {
          ADMIN_PASSWORD: "SuperStrongProdPassword#2026",
          SESSION_SECRET: "AnotherSuperStrongSessionSecret#998877",
        },
        "https://portal.example/api/admin/security/posture",
      );
      expect(posture.checks.length).toBeGreaterThanOrEqual(5);
      expect(JSON.stringify(posture)).not.toContain("SuperStrongProdPassword");
      expect(JSON.stringify(posture)).not.toContain("AnotherSuperStrongSessionSecret");

      const exported = buildRedactedSecurityReport({
        siteName: "Tonalis Press",
        posture,
        integrity: repaired.postReport,
      });
      expect(exported.markdown).toContain("运行安全体检摘要");
      expect(exported.markdown).not.toContain("ADMIN_PASSWORD");
      expect(exported.markdown).not.toContain("SESSION_SECRET");
      expect(sanitizeSecurityReportText("ADMIN_PASSWORD=123456789")).not.toContain("123456789");

      expect(evaluatePasswordPolicy("12345").acceptable).toBe(false);
      expect(evaluatePasswordPolicy("Strong#Pass2026!Secure").acceptable).toBe(true);
    });

    it("serves authenticated enterprise security endpoints and blocks unauthenticated / traversal requests", async () => {
      const db = createSqliteD1();
      const env: AppEnv = {
        DB: db,
        ASSETS: { fetch: async () => new Response("ok") } as unknown as Fetcher,
        ADMIN_PASSWORD: "StrongTestPassword#2026",
        SESSION_SECRET: "StrongTestSessionSecret#20260101",
      };
      const ctx = {
        waitUntil() {},
        passThroughOnException() {},
        props: {},
      } as unknown as ExecutionContext;
      const origin = "https://sec.example";

      // Encoded backslash / control-char traversal blocked with 400
      const travRes = await worker.fetch(new Request(`${origin}/api/..%5cetc%5cpasswd`), env, ctx);
      expect(travRes.status).toBe(400);

      // Unauthenticated posture request blocked with 401
      const unauth = await worker.fetch(new Request(`${origin}/api/admin/security/posture`), env, ctx);
      expect(unauth.status).toBe(401);

      // Login
      const loginRes = await worker.fetch(
        new Request(`${origin}/api/auth/login`, {
          method: "POST",
          headers: { Origin: origin, "Content-Type": "application/json" },
          body: JSON.stringify({ password: env.ADMIN_PASSWORD }),
        }),
        env,
        ctx,
      );
      expect(loginRes.status).toBe(200);
      const cookie = (loginRes.headers.get("Set-Cookie") || "").split(";")[0]!;

      const postureRes = await worker.fetch(
        new Request(`${origin}/api/admin/security/posture`, { headers: { Cookie: cookie } }),
        env,
        ctx,
      );
      expect(postureRes.status).toBe(200);
      const postureBody = (await postureRes.json()) as { report: { checks: unknown[] } };
      expect(postureBody.report.checks.length).toBeGreaterThanOrEqual(5);

      const auditRes = await worker.fetch(
        new Request(`${origin}/api/admin/security/audit-logs`, { headers: { Cookie: cookie } }),
        env,
        ctx,
      );
      expect(auditRes.status).toBe(200);

      const integrityRes = await worker.fetch(
        new Request(`${origin}/api/admin/security/integrity`, { headers: { Cookie: cookie } }),
        env,
        ctx,
      );
      expect(integrityRes.status).toBe(200);

      const scanRes = await worker.fetch(
        new Request(`${origin}/api/admin/security/content-scan`, { headers: { Cookie: cookie } }),
        env,
        ctx,
      );
      expect(scanRes.status).toBe(200);
    });
  });
});
