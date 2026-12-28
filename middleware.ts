import { getToken } from "next-auth/jwt";
import { NextResponse } from "next/server";
import type { NextFetchEvent, NextRequest } from "next/server";
import { Ratelimit } from "@upstash/ratelimit";
import { upstashRedis as edgeRedis } from "@/lib/redis";
import {
  getRoleHomePath,
  isAllowedRequestOrigin,
  sanitizeCallbackUrl,
} from "@/lib/security-validators";
import { extractClientIp, isLoopbackIp } from "@/lib/waf-ip";
import {
  applyNoCacheHeaders,
  applySecurityHeaders,
  buildContentSecurityPolicy,
  createCorsPreflightResponse,
} from "@/lib/middleware-headers";
import { inspectRequestForWafThreats } from "@/lib/middleware-waf";

interface EdgeRateLimitRecord {
  count: number;
  resetTime: number;
}

interface EdgeBlacklistCacheEntry {
  blocked: boolean;
  reason?: string;
  expiresAtMs: number;
}

const MAX_EDGE_MAP_SIZE = 5000;
const BLACKLIST_CACHE_ALLOW_TTL_MS = 5 * 1000;
const BLACKLIST_CACHE_BLOCK_TTL_MS = 15 * 1000;
const BLOCKED_LOG_THROTTLE_MS = 60 * 1000;

const loginRateLimitMap = new Map<string, EdgeRateLimitRecord>();
const edgeBlacklistCache = new Map<string, EdgeBlacklistCacheEntry>();
const blockedLogThrottleMap = new Map<string, number>();

// Dual-Key Layer 1 (Edge Middleware): Rate limiter berbasis IP via Upstash Redis + Ephemeral Cache
const edgeLoginIpEphemeralCache = new Map<string, number>();
const edgeLoginIpRatelimit = edgeRedis
  ? new Ratelimit({
      redis: edgeRedis,
      limiter: Ratelimit.slidingWindow(15, "60 s"),
      analytics: true,
      prefix: "@agri_ratelimit:edge_login_ip",
      ephemeralCache: edgeLoginIpEphemeralCache,
    })
  : null;

const ROLE_ROUTE_RULES: Array<{
  prefix: string;
  requiredRole: string;
  alertSeverity: "WARN" | "ALERT";
  buildMessage: (username: string | undefined, role: string | undefined, pathname: string) => string;
}> = [
  {
    prefix: "/petani",
    requiredRole: "PETANI",
    alertSeverity: "WARN",
    buildMessage: (username, role, pathname) =>
      `User '${username}' (role '${role}') mencoba mengakses rute Petani '${pathname}'.`,
  },
  {
    prefix: "/hub",
    requiredRole: "HUB",
    alertSeverity: "WARN",
    buildMessage: (username, role, pathname) =>
      `User '${username}' (role '${role}') mencoba mengakses rute Hub '${pathname}'.`,
  },
  {
    prefix: "/restoran",
    requiredRole: "RESTAURANT",
    alertSeverity: "WARN",
    buildMessage: (username, role, pathname) =>
      `User '${username}' (role '${role}') mencoba mengakses rute Restoran '${pathname}'.`,
  },
  {
    prefix: "/admin",
    requiredRole: "ADMIN",
    alertSeverity: "ALERT",
    buildMessage: (username, role) =>
      `User '${username}' dengan role '${role}' mencoba membobol modul Administrator. Akses ditolak.`,
  },
];

function setBoundedMap<K, V>(
  map: Map<K, V>,
  key: K,
  value: V,
  maxSize = MAX_EDGE_MAP_SIZE
) {
  if (map.size >= maxSize && !map.has(key)) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) {
      map.delete(oldestKey);
    }
  }
  map.set(key, value);
}

function matchRoutePrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

function checkMemoryLoginEdgeRateLimit(
  clientIp: string,
  maxAttempts = 15,
  windowMs = 60 * 1000
): { allowed: boolean; remaining: number } {
  const now = Date.now();
  const record = loginRateLimitMap.get(clientIp);

  if (!record || now > record.resetTime) {
    setBoundedMap(loginRateLimitMap, clientIp, {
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

async function checkLoginEdgeRateLimit(
  clientIp: string,
  event: NextFetchEvent,
  maxAttempts = 15,
  windowMs = 60 * 1000
): Promise<{ allowed: boolean; remaining: number }> {
  if (edgeLoginIpRatelimit) {
    try {
      const result = await edgeLoginIpRatelimit.limit(`ip:${clientIp}`);
      if (result.pending && typeof event?.waitUntil === "function") {
        event.waitUntil(result.pending);
      }
      return { allowed: result.success, remaining: result.remaining };
    } catch {
      // Fallback ke in-memory jika Redis tidak dapat dijangkau dari Edge
    }
  }

  return checkMemoryLoginEdgeRateLimit(clientIp, maxAttempts, windowMs);
}

async function signWafLogPayload(
  ts: string,
  action: string,
  pathname: string,
  clientIp: string,
  severity: string
): Promise<string> {
  const secret = process.env.NEXTAUTH_SECRET || "";
  if (!secret) return "";

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signatureBuffer = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(`${ts}:${action}:${pathname}:${clientIp}:${severity}`)
  );
  return Array.from(new Uint8Array(signatureBuffer))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function checkEdgeIpBlacklist(
  clientIp: string,
  now: number
): Promise<{ blocked: boolean; reason?: string }> {
  const cached = edgeBlacklistCache.get(clientIp);
  if (cached && cached.expiresAtMs > now) {
    return { blocked: cached.blocked, reason: cached.reason };
  }

  if (!edgeRedis) {
    return { blocked: false };
  }

  try {
    const redisEntry = await edgeRedis.get<{
      reason?: string;
      expiresAt?: string | null;
    }>(`waf:blocked_ip:${clientIp}`);

    const isActivelyBlocked = Boolean(
      redisEntry &&
        (!redisEntry.expiresAt || new Date(redisEntry.expiresAt).getTime() > now)
    );

    const reason = isActivelyBlocked
      ? redisEntry?.reason || "Alamat IP terdaftar dalam daftar hitam WAF."
      : undefined;

    setBoundedMap(edgeBlacklistCache, clientIp, {
      blocked: isActivelyBlocked,
      reason,
      expiresAtMs:
        now + (isActivelyBlocked ? BLACKLIST_CACHE_BLOCK_TTL_MS : BLACKLIST_CACHE_ALLOW_TTL_MS),
    });

    return { blocked: isActivelyBlocked, reason };
  } catch {
    return { blocked: false };
  }
}

async function readSessionToken(req: NextRequest) {
  if (req.cookies.has("__Secure-next-auth.session-token")) {
    return getToken({
      req,
      secret: process.env.NEXTAUTH_SECRET,
      secureCookie: true,
    });
  }
  if (req.cookies.has("next-auth.session-token")) {
    return getToken({
      req,
      secret: process.env.NEXTAUTH_SECRET,
      secureCookie: false,
    });
  }
  return null;
}

export async function middleware(req: NextRequest, event: NextFetchEvent) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const pathname = req.nextUrl.pathname;
  const isDev = process.env.NODE_ENV !== "production";
  const isHttps =
    req.nextUrl.protocol === "https:" ||
    req.headers.get("x-forwarded-proto") === "https" ||
    (process.env.NEXTAUTH_URL?.startsWith("https://") ?? false);

  const createRedirect = (target: string, statusCode: 303 | 307 = 307) => {
    const response = NextResponse.redirect(new URL(target, req.url), statusCode);
    applyNoCacheHeaders(response);
    return applySecurityHeaders(response, nonce, isHttps, isDev);
  };

  const createBlockedResponse = (message: string, status = 403) => {
    const response = new NextResponse(JSON.stringify({ error: message }), {
      status,
      headers: { "Content-Type": "application/json" },
    });
    return applySecurityHeaders(response, nonce, isHttps, isDev);
  };

  const origin = req.headers.get("origin");
  const host = req.headers.get("host") || "";
  const isAllowedOrigin = isAllowedRequestOrigin(origin, host, isDev);

  if (req.method === "OPTIONS") {
    return createCorsPreflightResponse(
      origin,
      isAllowedOrigin,
      pathname.startsWith("/api/"),
      nonce,
      isHttps,
      isDev
    );
  }

  const clientIp = extractClientIp(req.headers);

  if (
    pathname === "/api/waf/block-ip" &&
    (req.method === "POST" || req.method === "DELETE")
  ) {
    edgeBlacklistCache.clear();
  }

  const dispatchWafAlert = (
    action: string,
    message: string,
    severity = "ALERT",
    metadata: Record<string, unknown> = {}
  ) => {
    try {
      const wafLogUrl = new URL("/api/waf/log", req.url).toString();
      const timestamp = String(Date.now());
      const logPromise = signWafLogPayload(
        timestamp,
        action,
        pathname,
        clientIp,
        severity
      )
        .then((signature) =>
          fetch(wafLogUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(signature
                ? { "x-waf-ts": timestamp, "x-waf-sig": signature }
                : {}),
            },
            body: JSON.stringify({
              severity,
              action,
              message,
              endpoint: pathname,
              method: req.method,
              ipAddress: clientIp,
              userAgent: req.headers.get("user-agent"),
              metadata,
            }),
          })
        )
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.autoBanned && typeof data.blockedIp === "string") {
            setBoundedMap(edgeBlacklistCache, data.blockedIp, {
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
    } catch {
      // Non-blocking WAF telemetry
    }
  };

  const isInternalWafLogApi = pathname === "/api/waf/log";

  // 1. Edge IP Blacklist Pre-Check (Redis / Edge Cache)
  if (!isInternalWafLogApi && !isLoopbackIp(clientIp)) {
    const now = Date.now();
    const blacklistStatus = await checkEdgeIpBlacklist(clientIp, now);

    if (blacklistStatus.blocked) {
      const lastLoggedAt = blockedLogThrottleMap.get(clientIp) || 0;
      if (now - lastLoggedAt > BLOCKED_LOG_THROTTLE_MS) {
        setBoundedMap(blockedLogThrottleMap, clientIp, now);
        dispatchWafAlert(
          "BLOCKED_IP_ACCESS_ATTEMPT",
          `Permintaan dari IP terblokir (${clientIp}) ditolak pada tahap Pre-check WAF.`,
          "ALERT",
          {
            ip: clientIp,
            endpoint: pathname,
            reason: blacklistStatus.reason || "Blacklisted IP",
          }
        );
      }

      const blockedResponse = createBlockedResponse(
        "Akses ditolak oleh WAF AgriApp: Alamat IP Anda masuk dalam daftar hitam (Blacklist).",
        403
      );
      blockedResponse.headers.set("X-WAF-Blocked", "true");
      return blockedResponse;
    }
  }

  // 2. Edge Brute-Force Rate Limiter for Credentials Login (Dual-Key Layer 1: IP di Redis + Ephemeral Cache)
  if (req.method === "POST" && pathname.includes("/api/auth/callback/credentials")) {
    const rateCheck = await checkLoginEdgeRateLimit(clientIp, event, 15, 60 * 1000);
    if (!rateCheck.allowed) {
      dispatchWafAlert(
        "AUTH_BRUTE_FORCE_BLOCKED",
        `Percobaan brute-force login terdeteksi dari IP ${clientIp}. Diblokir oleh Rate Limiter Edge.`,
        "ALERT",
        { ip: clientIp, endpoint: pathname }
      );

      const rateLimitResponse = new NextResponse(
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
      return applySecurityHeaders(rateLimitResponse, nonce, isHttps, isDev);
    }
  }

  // 3. URL & Query WAF Threat Inspection (XSS, SQLi, Path Traversal, CRLF, Open Redirect)
  if (!isInternalWafLogApi) {
    const threat = inspectRequestForWafThreats(
      pathname,
      req.nextUrl.search || "",
      req.nextUrl.searchParams,
      req.nextUrl.origin
    );
    if (threat) {
      dispatchWafAlert(
        threat.action,
        threat.message,
        threat.severity,
        threat.metadata
      );
      return createBlockedResponse(threat.clientError, threat.status);
    }
  }

  // 4. Auth & RBAC Routing
  const token = await readSessionToken(req);
  const userRole = token?.role;
  const isServerAction = req.headers.has("next-action");

  if (
    req.method === "POST" &&
    !isServerAction &&
    (pathname === "/register" || pathname === "/login")
  ) {
    return createRedirect(pathname, 303);
  }

  if (
    pathname === "/login" &&
    (req.nextUrl.searchParams.has("username") ||
      req.nextUrl.searchParams.has("password"))
  ) {
    const callbackUrl = req.nextUrl.searchParams.get("callbackUrl");
    const cleanLoginUrl = callbackUrl
      ? `/login?callbackUrl=${encodeURIComponent(callbackUrl)}`
      : "/login";
    return createRedirect(cleanLoginUrl);
  }

  const matchedRoleRule = ROLE_ROUTE_RULES.find((rule) =>
    matchRoutePrefix(pathname, rule.prefix)
  );
  const isProtectedRoute = Boolean(matchedRoleRule);

  if (isProtectedRoute && !token) {
    if (matchedRoleRule?.prefix === "/admin") {
      dispatchWafAlert(
        "UNAUTHORIZED_ADMIN_ACCESS",
        "Percobaan akses tidak terotorisasi ke modul Administrator dari user anonim.",
        "ALERT",
        { url: pathname }
      );
    }
    const safeCallback = sanitizeCallbackUrl(pathname) || "/";
    return createRedirect(`/login?callbackUrl=${encodeURIComponent(safeCallback)}`);
  }

  if (
    token &&
    (req.method === "GET" || req.method === "HEAD") &&
    (pathname === "/" || pathname === "/login" || pathname === "/register")
  ) {
    const targetHome = getRoleHomePath(userRole);
    if (targetHome !== "/" || pathname !== "/") {
      return createRedirect(targetHome);
    }
  }

  if (matchedRoleRule && userRole !== matchedRoleRule.requiredRole) {
    dispatchWafAlert(
      "RBAC_BYPASS_ATTEMPT",
      matchedRoleRule.buildMessage(token?.username, userRole, pathname),
      matchedRoleRule.alertSeverity,
      { username: token?.username, role: userRole, targetUrl: pathname }
    );
    return createRedirect(getRoleHomePath(userRole));
  }

  // Batasan tegas ruang negosiasi: hanya untuk penjual & pembeli (ADMIN dilarang masuk/intervensi)
  if (matchRoutePrefix(pathname, "/negosiasi")) {
    if (!token) {
      const safeCallback = sanitizeCallbackUrl(pathname) || "/negosiasi";
      return createRedirect(`/login?callbackUrl=${encodeURIComponent(safeCallback)}`);
    }
    if (userRole === "ADMIN") {
      dispatchWafAlert(
        "ADMIN_NEGOTIATION_BOUNDARY",
        `Admin '${token?.username}' mencoba mengakses ruang negosiasi penjual-pembeli '${pathname}'. Akses ditolak sesuai kebijakan non-intervensi.`,
        "WARN",
        { username: token?.username, role: userRole, targetUrl: pathname }
      );
      return createRedirect("/admin");
    }
  }

  // 5. Forward authorized request with CSP nonce & security headers
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set(
    "Content-Security-Policy",
    buildContentSecurityPolicy(nonce, isHttps, isDev)
  );

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });

  if (
    isProtectedRoute ||
    pathname === "/" ||
    pathname === "/login" ||
    pathname === "/register" ||
    pathname.startsWith("/api/auth")
  ) {
    applyNoCacheHeaders(response);
  }

  if (origin && isAllowedOrigin && pathname.startsWith("/api/")) {
    response.headers.set("Access-Control-Allow-Origin", origin);
    response.headers.set("Vary", "Origin");
  }

  return applySecurityHeaders(response, nonce, isHttps, isDev);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|uploads).*)"],
};
