import { getToken } from "next-auth/jwt";
import { NextResponse } from "next/server";
import type { NextFetchEvent, NextRequest } from "next/server";
import { Redis } from "@upstash/redis";
import {
  getRoleHomePath,
  safeDecodeRecursive,
  sanitizeCallbackUrl,
} from "@/lib/security-validators";
import { extractClientIp, isLoopbackIp } from "@/lib/waf-ip";

// Helper untuk menyusun CSP Header ketat berbasis nonce per-request (Bebas wildcard & unsafe-inline untuk OWASP ZAP)
const getCspValue = (nonce: string, isHttps: boolean, isDev: boolean) => {
  const scriptSrc = isDev
    ? `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'unsafe-eval'`
    : `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`;
  const styleSrc = isDev
    ? `style-src 'self' 'unsafe-inline'`
    : `style-src 'self' 'nonce-${nonce}'`;
  const upgradeDirective = isHttps ? " upgrade-insecure-requests;" : "";
  return `default-src 'self'; ${scriptSrc}; ${styleSrc}; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self'; child-src 'self'; media-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none';${upgradeDirective}`;
};

// Helper terpusat untuk menginjeksi seluruh security headers pada setiap respons (termasuk error, redirect, dan API)
const applySecurityHeaders = (
  res: NextResponse,
  nonce: string,
  isHttps: boolean,
  isDev: boolean
) => {
  res.headers.set("X-DNS-Prefetch-Control", "on");
  if (isHttps) {
    res.headers.set(
      "Strict-Transport-Security",
      "max-age=63072000; includeSubDomains; preload"
    );
  }
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "origin-when-cross-origin");
  res.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()"
  );
  res.headers.set("Cross-Origin-Opener-Policy", "same-origin");
  res.headers.set("Cross-Origin-Resource-Policy", "same-origin");
  res.headers.set("Content-Security-Policy", getCspValue(nonce, isHttps, isDev));
  return res;
};

// Store in-memory khusus Edge untuk Rate Limiting Brute Force Login
interface EdgeRateLimitRecord {
  count: number;
  resetTime: number;
}
const loginRateLimitMap = new Map<string, EdgeRateLimitRecord>();

// Edge Redis Client (Opsional: jika UPSTASH_REDIS_REST_URL / KV_REST_API_URL tersedia di Vercel)
const edgeRedisUrl =
  process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const edgeRedisToken =
  process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const edgeRedis =
  edgeRedisUrl && edgeRedisToken
    ? new Redis({ url: edgeRedisUrl, token: edgeRedisToken })
    : null;

// Cache singkat di Edge untuk hasil Pre-check daftar hitam IP (agar query cepat & hemat latensi DB)
interface EdgeBlacklistCacheEntry {
  blocked: boolean;
  reason?: string;
  expiresAtMs: number;
}
const edgeBlacklistCache = new Map<string, EdgeBlacklistCacheEntry>();
const blockedLogThrottleMap = new Map<string, number>();

const BLACKLIST_CACHE_ALLOW_TTL_MS = 5 * 1000; // 5 detik untuk IP bersih (perubahan blokir terasa instan)
const BLACKLIST_CACHE_BLOCK_TTL_MS = 15 * 1000; // 15 detik untuk IP terblokir
const BLOCKED_LOG_THROTTLE_MS = 60 * 1000; // Maks 1 log per IP per menit saat IP terblokir mencoba akses lagi

function checkLoginEdgeRateLimit(
  ip: string,
  maxAttempts = 3,
  windowMs = 60 * 1000
): { allowed: boolean; remaining: number } {
  const now = Date.now();
  const record = loginRateLimitMap.get(ip);

  if (!record || now > record.resetTime) {
    loginRateLimitMap.set(ip, {
      count: 1,
      resetTime: now + windowMs,
    });
    return { allowed: true, remaining: maxAttempts - 1 };
  }

  if (record.count >= maxAttempts) {
    return { allowed: false, remaining: 0 };
  }

  record.count += 1;
  return { allowed: true, remaining: maxAttempts - record.count };
}

export async function middleware(req: NextRequest, event: NextFetchEvent) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const url = req.nextUrl.pathname;
  const isDev = process.env.NODE_ENV !== "production";
  const isHttps =
    req.nextUrl.protocol === "https:" ||
    req.headers.get("x-forwarded-proto") === "https" ||
    (process.env.NEXTAUTH_URL?.startsWith("https://") ?? false);

  // Helper untuk mencocokkan route prefix dengan batas segmen '/' yang valid
  const matchRoutePrefix = (path: string, prefix: string) =>
    path === prefix || path.startsWith(`${prefix}/`);

  // Helper untuk redirect dengan header anti-cache & security headers lengkap (pakai 303 agar POST beralih ke GET)
  const createRedirect = (target: string, statusCode: 303 | 307 = 307) => {
    const res = NextResponse.redirect(new URL(target, req.url), statusCode);
    res.headers.set(
      "Cache-Control",
      "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0"
    );
    res.headers.set("Pragma", "no-cache");
    res.headers.set("Expires", "0");
    return applySecurityHeaders(res, nonce, isHttps, isDev);
  };

  // Helper untuk respons blokir WAF dengan status error dan security headers lengkap
  const createBlockedResponse = (message: string, status = 403) => {
    const res = new NextResponse(JSON.stringify({ error: message }), {
      status,
      headers: { "Content-Type": "application/json" },
    });
    return applySecurityHeaders(res, nonce, isHttps, isDev);
  };

  // Validasi CORS & Isolasi Domain ketat: Hanya izinkan same-host exact match (anti Cross-Domain Misconfiguration)
  const origin = req.headers.get("origin");
  const host = (req.headers.get("host") || "").toLowerCase();
  const isAllowedOrigin = (() => {
    if (!origin) return true;
    try {
      const parsedOrigin = new URL(origin);
      const originHost = parsedOrigin.host.toLowerCase();
      if (host && originHost === host) return true;
      if (process.env.NEXTAUTH_URL) {
        const expected = new URL(process.env.NEXTAUTH_URL);
        if (parsedOrigin.origin === expected.origin) return true;
      }
      if (
        isDev &&
        (parsedOrigin.hostname === "localhost" || parsedOrigin.hostname === "127.0.0.1")
      ) {
        return true;
      }
      return false;
    } catch {
      return false;
    }
  })();

  if (req.method === "OPTIONS") {
    if (!origin || !isAllowedOrigin || !url.startsWith("/api/")) {
      return applySecurityHeaders(new NextResponse(null, { status: 403 }), nonce, isHttps, isDev);
    }
    const preflightRes = new NextResponse(null, { status: 204 });
    preflightRes.headers.set("Access-Control-Allow-Origin", origin);
    preflightRes.headers.set(
      "Access-Control-Allow-Methods",
      "GET, POST, PUT, DELETE, OPTIONS"
    );
    preflightRes.headers.set(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization"
    );
    preflightRes.headers.set("Access-Control-Allow-Credentials", "true");
    preflightRes.headers.set("Vary", "Origin");
    return applySecurityHeaders(preflightRes, nonce, isHttps, isDev);
  }

  // Ekstrak IP Klien yang akurat dari header Vercel (x-real-ip / indeks pertama x-forwarded-for)
  const clientIp = extractClientIp(req.headers);

  // Jika admin baru saja mengubah daftar blokir IP, kosongkan cache Edge isolate ini agar langsung sinkron
  if (url === "/api/waf/block-ip" && (req.method === "POST" || req.method === "DELETE")) {
    edgeBlacklistCache.clear();
  }

  // Helper untuk membuat HMAC signature internal Edge -> /api/waf/* (Anti-Log Forging OWASP A09)
  const signWafPayload = async (ts: string, action: string, target: string) => {
    const secret = process.env.NEXTAUTH_SECRET || "";
    if (!secret) return "";
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey(
      "raw",
      enc.encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );
    const sigBuf = await crypto.subtle.sign("HMAC", key, enc.encode(`${ts}:${action}:${target}`));
    return Array.from(new Uint8Array(sigBuf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  };

  // Helper untuk mencatat WAF event asinkron (+ menerima status auto-ban dari /api/waf/log)
  const sendWafAlert = (
    action: string,
    message: string,
    severity = "ALERT",
    meta: Record<string, unknown> = {}
  ) => {
    try {
      const wafLogUrl = new URL("/api/waf/log", req.url).toString();
      const ts = String(Date.now());
      const logPromise = signWafPayload(ts, action, url)
        .then((sig) =>
          fetch(wafLogUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(sig ? { "x-waf-ts": ts, "x-waf-sig": sig } : {}),
            },
            body: JSON.stringify({
              severity,
              action,
              message,
              endpoint: url,
              method: req.method,
              ipAddress: clientIp,
              userAgent: req.headers.get("user-agent"),
              metadata: meta,
            }),
          })
        )
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.autoBanned && typeof data.blockedIp === "string") {
            edgeBlacklistCache.set(data.blockedIp, {
              blocked: true,
              reason: `Auto-Ban WAF dipicu oleh ${action}`,
              expiresAtMs: Date.now() + BLACKLIST_CACHE_BLOCK_TTL_MS,
            });
          }
        })
        .catch(() => {});

      if (typeof event?.waitUntil === "function") {
        event.waitUntil(logPromise);
      }
    } catch {}
  };

  // =========================================================================
  // PRE-CHECK WAF (TAHAP AWAL SEBELUM INSPEKSI PAYLOAD & PENGECEKAN OTORISASI)
  // Query cepat ke daftar hitam IP (Upstash Redis / tabel PostgreSQL blocked_ips)
  // =========================================================================
  const isInternalWafApi = url === "/api/waf/log" || url === "/api/waf/check-ip";
  if (!isInternalWafApi && !isLoopbackIp(clientIp)) {
    const now = Date.now();
    let blacklistStatus: { blocked: boolean; reason?: string } | null = null;

    // 1. Jika Upstash Redis tersedia, lakukan query key-value langsung di lapisan Edge
    if (edgeRedis) {
      try {
        const redisEntry = await edgeRedis.get<{
          reason?: string;
          expiresAt?: string | null;
        }>(`waf:blocked_ip:${clientIp}`);
        if (
          redisEntry &&
          (!redisEntry.expiresAt || new Date(redisEntry.expiresAt).getTime() > now)
        ) {
          blacklistStatus = {
            blocked: true,
            reason: redisEntry.reason || "Alamat IP terdaftar dalam daftar hitam WAF.",
          };
        } else {
          blacklistStatus = { blocked: false };
        }
      } catch {
        // Fallback ke pengecekan cache/database jika Redis tidak merespons
        blacklistStatus = null;
      }
    }

    // 2. Jika Redis tidak dikonfigurasi/gagal, cek cache Edge singkat -> query tabel blocked_ips via /api/waf/check-ip
    if (!blacklistStatus) {
      const cached = edgeBlacklistCache.get(clientIp);
      if (cached && cached.expiresAtMs > now) {
        blacklistStatus = { blocked: cached.blocked, reason: cached.reason };
      } else {
        try {
          const checkUrl = new URL(
            `/api/waf/check-ip?ip=${encodeURIComponent(clientIp)}`,
            req.url
          ).toString();
          const ts = String(now);
          const sig = await signWafPayload(ts, "WAF_CHECK_IP", clientIp);

          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 1500);
          try {
            const checkRes = await fetch(checkUrl, {
              method: "GET",
              headers: sig ? { "x-waf-ts": ts, "x-waf-sig": sig } : {},
              cache: "no-store",
              signal: controller.signal,
            });
            if (checkRes.ok) {
              const data = (await checkRes.json()) as {
                blocked?: boolean;
                reason?: string;
              };
              const isBlocked = Boolean(data?.blocked);
              blacklistStatus = { blocked: isBlocked, reason: data?.reason };
              edgeBlacklistCache.set(clientIp, {
                blocked: isBlocked,
                reason: data?.reason,
                expiresAtMs:
                  now +
                  (isBlocked ? BLACKLIST_CACHE_BLOCK_TTL_MS : BLACKLIST_CACHE_ALLOW_TTL_MS),
              });
            }
          } finally {
            clearTimeout(timeoutId);
          }
        } catch {
          // Fail-open jika pengecekan internal timeout agar ketersediaan layanan tetap terjaga
          blacklistStatus = { blocked: false };
        }
      }
    }

    if (blacklistStatus?.blocked) {
      const lastLogged = blockedLogThrottleMap.get(clientIp) || 0;
      if (now - lastLogged > BLOCKED_LOG_THROTTLE_MS) {
        blockedLogThrottleMap.set(clientIp, now);
        sendWafAlert(
          "BLOCKED_IP_ACCESS_ATTEMPT",
          `Permintaan dari IP terblokir (${clientIp}) ditolak pada tahap Pre-check WAF.`,
          "ALERT",
          {
            ip: clientIp,
            endpoint: url,
            reason: blacklistStatus.reason || "Blacklisted IP",
          }
        );
      }

      const blockedRes = createBlockedResponse(
        "Akses ditolak oleh WAF AgriApp: Alamat IP Anda masuk dalam daftar hitam (Blacklist).",
        403
      );
      blockedRes.headers.set("X-WAF-Blocked", "true");
      return blockedRes;
    }
  }

  // 0. RATE LIMITING LOGIN: Blokir brute-force login pada Vercel Edge dengan status 429
  if (req.method === "POST" && url.includes("/api/auth/callback/credentials")) {
    const rateCheck = checkLoginEdgeRateLimit(clientIp, 15, 60 * 1000);
    if (!rateCheck.allowed) {
      sendWafAlert(
        "AUTH_BRUTE_FORCE_BLOCKED",
        `Percobaan brute-force login terdeteksi dari IP ${clientIp}. Diblokir oleh Rate Limiter Edge.`,
        "ALERT",
        { ip: clientIp, endpoint: url }
      );

      const rateLimitRes = new NextResponse(
        JSON.stringify({
          error: "Terlalu banyak percobaan login gagal. Silakan coba lagi setelah 1 menit.",
        }),
        {
          status: 429,
          headers: {
            "Content-Type": "application/json",
            "Retry-After": "60",
          },
        }
      );
      return applySecurityHeaders(rateLimitRes, nonce, isHttps, isDev);
    }
  }

  // 1. INSPEKSI WAF URL & PARAMETER (OWASP Top 10: A01 Open Redirect, A03 Injection, A05 Misconfiguration)
  if (!isInternalWafApi) {
    const rawSearch = req.nextUrl.search || "";

    // Batasi panjang path & query string (Cegah Buffer/ReDoS & URL flooding)
    if (url.length > 512 || rawSearch.length > 2048) {
      sendWafAlert(
        "URL_LENGTH_EXCEEDED",
        `Permintaan ditolak: panjang URL/query melebihi batas aman pada '${url.slice(0, 120)}'`,
        "WARN",
        { pathLength: url.length, queryLength: rawSearch.length }
      );
      return createBlockedResponse("URL permintaan terlalu panjang atau tidak valid.", 400);
    }

    const decodedPathRes = safeDecodeRecursive(url);
    const decodedQueryRes = safeDecodeRecursive(rawSearch);

    // Tolak encoding persen yang rusak/malformed (%E0%A4%A, dsb.)
    if (decodedPathRes.malformed || decodedQueryRes.malformed) {
      sendWafAlert(
        "MALFORMED_URL_ENCODING",
        `Akses diblokir oleh WAF: Encoding URL tidak valid pada '${url.slice(0, 120)}'`,
        "WARN",
        { url: url.slice(0, 120) }
      );
      return createBlockedResponse("Format encoding URL tidak valid.", 400);
    }

    const fullPath = `${url} ${decodedPathRes.decoded}`.toLowerCase();
    const fullQuery = `${rawSearch} ${decodedQueryRes.decoded}`.toLowerCase();

    // Deteksi Null-Byte & CRLF Injection (HTTP Response Splitting)
    if (
      fullPath.includes("\u0000") ||
      fullQuery.includes("\u0000") ||
      fullPath.includes("\r") ||
      fullPath.includes("\n") ||
      fullQuery.includes("\r") ||
      fullQuery.includes("\n")
    ) {
      sendWafAlert(
        "CRLF_OR_NULL_BYTE_INJECTION",
        `Akses diblokir oleh WAF: Injeksi Null-Byte atau CRLF terdeteksi pada '${url.slice(0, 120)}'`,
        "CRITICAL",
        { url: url.slice(0, 120) }
      );
      return createBlockedResponse("Permintaan diblokir oleh WAF AgriApp (Karakter kontrol terlarang).");
    }

    // Deteksi Path Traversal (Directory Traversal, termasuk variasi encoded)
    if (
      fullPath.includes("../") ||
      fullPath.includes("..\\") ||
      fullQuery.includes("../") ||
      fullQuery.includes("..\\")
    ) {
      sendWafAlert(
        "PATH_TRAVERSAL_ATTACK",
        `Akses diblokir oleh WAF: Percobaan Path Traversal terdeteksi pada '${url.slice(0, 120)}'`,
        "CRITICAL",
        { url: url.slice(0, 120), search: rawSearch.slice(0, 200) }
      );
      return createBlockedResponse("Permintaan diblokir oleh WAF AgriApp (Path Traversal terdeteksi).");
    }

    // Deteksi Probe Berkas Sensitif / Scanning Bot
    if (
      fullPath.includes("/.env") ||
      fullPath.includes("/.git") ||
      fullPath.includes("wp-login") ||
      fullPath.includes("phpmyadmin") ||
      fullPath.includes("xmlrpc.php")
    ) {
      sendWafAlert(
        "SENSITIVE_FILE_PROBE",
        `Akses diblokir oleh WAF: Pemindaian berkas/path sensitif terdeteksi pada '${url.slice(0, 120)}'`,
        "CRITICAL",
        { url: url.slice(0, 120) }
      );
      return createBlockedResponse("Akses ditolak oleh Firewall Keamanan Sistem.");
    }

    // Deteksi Pola XSS (Cross-Site Scripting) dalam query URL maupun path
    const xssPatterns = [
      "<script",
      "</script",
      "<svg",
      "<iframe",
      "javascript:",
      "vbscript:",
      "data:text/html",
      "onerror=",
      "onload=",
      "onclick=",
      "onfocus=",
      "onmouseover=",
    ];
    if (xssPatterns.some((pat) => fullQuery.includes(pat) || fullPath.includes(pat))) {
      sendWafAlert(
        "XSS_ATTACK_DETECTED",
        `Akses diblokir oleh WAF: Injeksi Cross-Site Scripting (XSS) pada URL`,
        "ALERT",
        { url: url.slice(0, 120), search: rawSearch.slice(0, 200) }
      );
      return createBlockedResponse("Permintaan diblokir oleh WAF AgriApp (Pola XSS terdeteksi).");
    }

    // Deteksi Pola SQL Injection dalam query URL
    const sqliPatterns = [
      "union select",
      "union+select",
      "union all select",
      "' or '1'='1",
      "' or 1=1",
      " 1=1",
      "+1=1",
      "sleep(",
      "benchmark(",
      "pg_sleep(",
      ";--",
    ];
    if (sqliPatterns.some((pat) => fullQuery.includes(pat))) {
      sendWafAlert(
        "SQL_INJECTION_DETECTED",
        `Akses diblokir oleh WAF: Pola SQL Injection terdeteksi dalam kueri URL`,
        "CRITICAL",
        { search: rawSearch.slice(0, 200) }
      );
      return createBlockedResponse("Permintaan diblokir oleh WAF AgriApp (Pola SQL Injection terdeteksi).");
    }

    // Validasi Open Redirect pada query parameter navigasi (izinkan path relatif aman atau full URL same-origin)
    const redirectParamKeys = ["callbackUrl", "redirect", "next", "returnUrl", "url"];
    for (const key of redirectParamKeys) {
      const val = req.nextUrl.searchParams.get(key);
      if (val !== null && val.trim() !== "") {
        const safeTarget = sanitizeCallbackUrl(val, req.nextUrl.origin);
        let parsedPath = val.trim();
        if (parsedPath.startsWith("http://") || parsedPath.startsWith("https://")) {
          try {
            const p = new URL(parsedPath);
            if (p.origin === req.nextUrl.origin) {
              parsedPath = p.pathname;
            }
          } catch {}
        }
        const isSafeAuthPath = parsedPath === "/login" || parsedPath === "/register";
        if (!safeTarget && !isSafeAuthPath) {
          sendWafAlert(
            "OPEN_REDIRECT_ATTEMPT",
            `Akses diblokir oleh WAF: Percobaan Open Redirect pada parameter '${key}'`,
            "ALERT",
            { param: key, value: val.slice(0, 150) }
          );
          return createBlockedResponse("Parameter redirect tidak valid atau mengarah ke luar domain.");
        }
      }
    }
  }

  // Coba ambil token JWT NextAuth dari cookie HTTPS maupun non-HTTPS sebagai fallback
  let token = await getToken({
    req,
    secret: process.env.NEXTAUTH_SECRET,
    secureCookie: isHttps,
  });

  if (!token) {
    token = await getToken({
      req,
      secret: process.env.NEXTAUTH_SECRET,
      secureCookie: !isHttps,
    });
  }

  const role = token?.role;

  const isServerAction = req.headers.has("next-action");

  // Cegah error 405 Method Not Allowed jika ada native POST (bukan Server Action) langsung ke halaman /register atau /login
  if (req.method === "POST" && !isServerAction && (url === "/register" || url === "/login")) {
    return createRedirect(url, 303);
  }

  // Sanitasi URL /login jika terdapat query parameter kredensial (username/password)
  if (url === "/login") {
    const searchParams = req.nextUrl.searchParams;
    if (searchParams.has("username") || searchParams.has("password")) {
      const callbackUrl = searchParams.get("callbackUrl");
      return createRedirect(callbackUrl ? `/login?callbackUrl=${encodeURIComponent(callbackUrl)}` : "/login");
    }
  }

  const getRoleHome = (userRole?: string) => getRoleHomePath(userRole);

  // 1. Jika belum login dan mencoba mengakses protected routes
  const isProtected =
    matchRoutePrefix(url, "/petani") ||
    matchRoutePrefix(url, "/hub") ||
    matchRoutePrefix(url, "/restoran") ||
    matchRoutePrefix(url, "/admin");

  if (isProtected && !token) {
    if (matchRoutePrefix(url, "/admin")) {
      sendWafAlert(
        "UNAUTHORIZED_ADMIN_ACCESS",
        `Percobaan akses tidak terotorisasi ke modul Administrator dari user anonim.`,
        "ALERT",
        { url }
      );
    }

    const safeUrl = sanitizeCallbackUrl(url) || "/";
    return createRedirect(`/login?callbackUrl=${encodeURIComponent(safeUrl)}`);
  }

  // 2. Jika SUDAH login tapi membuka halaman utama (/), login, atau register (GET/HEAD), redirect ke dashboard role masing-masing
  if (
    token &&
    (req.method === "GET" || req.method === "HEAD") &&
    (url === "/" || url === "/login" || url === "/register")
  ) {
    const targetHome = getRoleHome(role);
    if (targetHome !== "/" || url !== "/") {
      return createRedirect(targetHome);
    }
  }

  // 3. Batasi akses role (RBAC ketat — pisahkan hak akses Admin, Pembeli, Restoran, Hub, & Petani)
  if (matchRoutePrefix(url, "/petani") && role !== "PETANI") {
    sendWafAlert(
      "RBAC_BYPASS_ATTEMPT",
      `User '${token?.username}' (role '${role}') mencoba mengakses rute Petani '${url}'.`,
      "WARN",
      { username: token?.username, role, targetUrl: url }
    );
    return createRedirect(getRoleHome(role));
  }
  if (matchRoutePrefix(url, "/hub") && role !== "HUB") {
    sendWafAlert(
      "RBAC_BYPASS_ATTEMPT",
      `User '${token?.username}' (role '${role}') mencoba mengakses rute Hub '${url}'.`,
      "WARN",
      { username: token?.username, role, targetUrl: url }
    );
    return createRedirect(getRoleHome(role));
  }
  if (matchRoutePrefix(url, "/restoran") && role !== "RESTAURANT") {
    sendWafAlert(
      "RBAC_BYPASS_ATTEMPT",
      `User '${token?.username}' (role '${role}') mencoba mengakses rute Restoran '${url}'.`,
      "WARN",
      { username: token?.username, role, targetUrl: url }
    );
    return createRedirect(getRoleHome(role));
  }
  if (matchRoutePrefix(url, "/admin") && role !== "ADMIN") {
    sendWafAlert(
      "RBAC_BYPASS_ATTEMPT",
      `User '${token?.username}' dengan role '${role}' mencoba membobol modul Administrator. Akses ditolak.`,
      "ALERT",
      { username: token?.username, role, targetUrl: url }
    );
    return createRedirect(getRoleHome(role));
  }

  // Teruskan request yang terotorisasi secara normal dengan x-nonce & CSP agar Next.js SSR menyuntikkan nonce ke skrip/style
  const csp = getCspValue(nonce, isHttps, isDev);
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const res = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  // Nonaktifkan cache browser/router untuk halaman auth, root, dan rute terproteksi agar status login/logout selalu segar
  if (
    isProtected ||
    url === "/" ||
    url === "/login" ||
    url === "/register" ||
    url.startsWith("/api/auth")
  ) {
    res.headers.set(
      "Cache-Control",
      "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0"
    );
    res.headers.set("Pragma", "no-cache");
    res.headers.set("Expires", "0");
  }

  if (origin && isAllowedOrigin && url.startsWith("/api/")) {
    res.headers.set("Access-Control-Allow-Origin", origin);
    res.headers.set("Vary", "Origin");
  }
  return applySecurityHeaders(res, nonce, isHttps, isDev);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|uploads).*)",
  ],
};
