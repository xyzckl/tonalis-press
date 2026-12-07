# Security Policy / 安全策略

## Built-in Security Safeguards / 内置安全防护红线

Tonalis Press enforces defense-in-depth at the Cloudflare Workers edge:
- **SQL Injection Prevention**: 100% parameterized D1 queries via `prepare().bind()`.
- **XSS & SSR Injection Prevention**: Strict HTML entity escaping on all SSR interpolations + allowlist sanitization on Markdown output (blocks `<script>`, inline event handlers, and `javascript:` / `vbscript:` / `data:` URIs).
- **SSRF Protection**: Worker-side outbound fetches strictly enforce `https:` and block loopback, RFC1918 private IPs, link-local / cloud metadata IPs (`169.254.169.254`), IPv6 private ranges, numeric IP obfuscation, and internal suffixes (`.local`, `.internal`).
- **Authentication & CSRF**: Constant-time password verification (SHA-256 + `timingSafeEqual`), HMAC-SHA256 `HttpOnly; Secure; SameSite=Strict` session cookies, D1-backed IP failure rate-limiting with exponential backoff, optional Turnstile verification, Cloudflare Access compatibility, and strict `Origin` / `Referer` verification on mutating API calls.
- **CSP & Security Headers**: Per-request cryptographic `nonce` CSP, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Strict-Transport-Security`.

## Reporting a Vulnerability / 报告安全漏洞

Please **do not** open public GitHub issues for sensitive security vulnerabilities.  
请**勿**在公开 Issue 中直接披露未修复的安全漏洞。

Instead, use GitHub's **Private Vulnerability Reporting** ("Security" tab → "Report a vulnerability") on the repository, providing:
1. A clear description of the vulnerability and reproduction steps.
2. Affected endpoint or component.
3. Suggested fix or mitigation (optional).

We aim to acknowledge reports within 48 hours and release a patch promptly.
