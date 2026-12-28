import { NextResponse } from "next/server";

export function buildContentSecurityPolicy(
  nonce: string,
  isHttps: boolean,
  isDev: boolean
): string {
  const scriptSrc = isDev
    ? `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'unsafe-eval'`
    : `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`;
  const styleSrc = isDev
    ? "style-src 'self' 'unsafe-inline'"
    : `style-src 'self' 'nonce-${nonce}'`;
  const upgradeDirective = isHttps ? " upgrade-insecure-requests;" : "";

  const directives = [
    "default-src 'self'",
    scriptSrc,
    styleSrc,
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "worker-src 'self'",
    "child-src 'self'",
    "media-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    ...(!isDev ? ["frame-ancestors 'none'"] : []),
  ];

  return `${directives.join("; ")};${upgradeDirective}`;
}

export function applySecurityHeaders(
  response: NextResponse,
  nonce: string,
  isHttps: boolean,
  isDev: boolean
): NextResponse {
  response.headers.set("X-DNS-Prefetch-Control", "on");
  if (isHttps && !isDev) {
    response.headers.set(
      "Strict-Transport-Security",
      "max-age=63072000; includeSubDomains; preload"
    );
  }
  if (!isDev) {
    response.headers.set("X-Frame-Options", "DENY");
    response.headers.set("Cross-Origin-Opener-Policy", "same-origin");
    response.headers.set("Cross-Origin-Resource-Policy", "same-origin");
  }
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "origin-when-cross-origin");
  response.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()"
  );
  response.headers.set(
    "Content-Security-Policy",
    buildContentSecurityPolicy(nonce, isHttps, isDev)
  );
  return response;
}

export function applyNoCacheHeaders(response: NextResponse): NextResponse {
  response.headers.set(
    "Cache-Control",
    "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0"
  );
  response.headers.set("Pragma", "no-cache");
  response.headers.set("Expires", "0");
  return response;
}

export function createCorsPreflightResponse(
  origin: string | null,
  isAllowedOrigin: boolean,
  isApiRoute: boolean,
  nonce: string,
  isHttps: boolean,
  isDev: boolean
): NextResponse {
  if (!origin || !isAllowedOrigin || !isApiRoute) {
    return applySecurityHeaders(
      new NextResponse(null, { status: 403 }),
      nonce,
      isHttps,
      isDev
    );
  }

  const preflight = new NextResponse(null, { status: 204 });
  preflight.headers.set("Access-Control-Allow-Origin", origin);
  preflight.headers.set(
    "Access-Control-Allow-Methods",
    "GET, POST, PUT, DELETE, OPTIONS"
  );
  preflight.headers.set(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization"
  );
  preflight.headers.set("Access-Control-Allow-Credentials", "true");
  preflight.headers.set("Vary", "Origin");
  return applySecurityHeaders(preflight, nonce, isHttps, isDev);
}
