import {
  safeDecodeRecursive,
  sanitizeCallbackUrl,
} from "@/lib/security-validators";

export interface WafThreatDetection {
  action: string;
  message: string;
  severity: "WARN" | "ALERT" | "CRITICAL";
  status: number;
  clientError: string;
  metadata: Record<string, unknown>;
}

const SENSITIVE_PROBE_PATTERNS = [
  "/.env",
  "/.git",
  "wp-login",
  "phpmyadmin",
  "xmlrpc.php",
];

const XSS_PATTERNS = [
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

const SQLI_PATTERNS = [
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

const REDIRECT_PARAM_KEYS = [
  "callbackUrl",
  "redirect",
  "next",
  "returnUrl",
  "url",
];

/**
 * Pure WAF inspector for URL pathname and query string (OWASP A01/A03/A05).
 * Returns a structured threat object if blocked, or null if the request is clean.
 */
export function inspectRequestForWafThreats(
  pathname: string,
  rawSearch: string,
  searchParams: URLSearchParams,
  requestOrigin: string
): WafThreatDetection | null {
  if (pathname.length > 512 || rawSearch.length > 2048) {
    return {
      action: "URL_LENGTH_EXCEEDED",
      message: `Permintaan ditolak: panjang URL/query melebihi batas aman pada '${pathname.slice(0, 120)}'`,
      severity: "WARN",
      status: 400,
      clientError: "URL permintaan terlalu panjang atau tidak valid.",
      metadata: { pathLength: pathname.length, queryLength: rawSearch.length },
    };
  }

  const decodedPath = safeDecodeRecursive(pathname);
  const decodedQuery = safeDecodeRecursive(rawSearch);

  if (decodedPath.malformed || decodedQuery.malformed) {
    return {
      action: "MALFORMED_URL_ENCODING",
      message: `Akses diblokir oleh WAF: Encoding URL tidak valid pada '${pathname.slice(0, 120)}'`,
      severity: "WARN",
      status: 400,
      clientError: "Format encoding URL tidak valid.",
      metadata: { url: pathname.slice(0, 120) },
    };
  }

  const fullPath = `${pathname} ${decodedPath.decoded}`.toLowerCase();
  const fullQuery = `${rawSearch} ${decodedQuery.decoded}`.toLowerCase();
  const combined = `${fullPath} ${fullQuery}`;

  if (/[\u0000\r\n]/.test(combined)) {
    return {
      action: "CRLF_OR_NULL_BYTE_INJECTION",
      message: `Akses diblokir oleh WAF: Injeksi Null-Byte atau CRLF terdeteksi pada '${pathname.slice(0, 120)}'`,
      severity: "CRITICAL",
      status: 403,
      clientError: "Permintaan diblokir oleh WAF AgriApp (Karakter kontrol terlarang).",
      metadata: { url: pathname.slice(0, 120) },
    };
  }

  if (combined.includes("../") || combined.includes("..\\")) {
    return {
      action: "PATH_TRAVERSAL_ATTACK",
      message: `Akses diblokir oleh WAF: Percobaan Path Traversal terdeteksi pada '${pathname.slice(0, 120)}'`,
      severity: "CRITICAL",
      status: 403,
      clientError: "Permintaan diblokir oleh WAF AgriApp (Path Traversal terdeteksi).",
      metadata: { url: pathname.slice(0, 120), search: rawSearch.slice(0, 200) },
    };
  }

  if (SENSITIVE_PROBE_PATTERNS.some((pattern) => fullPath.includes(pattern))) {
    return {
      action: "SENSITIVE_FILE_PROBE",
      message: `Akses diblokir oleh WAF: Pemindaian berkas/path sensitif terdeteksi pada '${pathname.slice(0, 120)}'`,
      severity: "CRITICAL",
      status: 403,
      clientError: "Akses ditolak oleh Firewall Keamanan Sistem.",
      metadata: { url: pathname.slice(0, 120) },
    };
  }

  if (XSS_PATTERNS.some((pattern) => combined.includes(pattern))) {
    return {
      action: "XSS_ATTACK_DETECTED",
      message: "Akses diblokir oleh WAF: Injeksi Cross-Site Scripting (XSS) pada URL",
      severity: "ALERT",
      status: 403,
      clientError: "Permintaan diblokir oleh WAF AgriApp (Pola XSS terdeteksi).",
      metadata: { url: pathname.slice(0, 120), search: rawSearch.slice(0, 200) },
    };
  }

  if (SQLI_PATTERNS.some((pattern) => fullQuery.includes(pattern))) {
    return {
      action: "SQL_INJECTION_DETECTED",
      message: "Akses diblokir oleh WAF: Pola SQL Injection terdeteksi dalam kueri URL",
      severity: "CRITICAL",
      status: 403,
      clientError: "Permintaan diblokir oleh WAF AgriApp (Pola SQL Injection terdeteksi).",
      metadata: { search: rawSearch.slice(0, 200) },
    };
  }

  for (const key of REDIRECT_PARAM_KEYS) {
    const value = searchParams.get(key);
    if (!value || value.trim() === "") continue;

    const safeTarget = sanitizeCallbackUrl(value, requestOrigin);
    let parsedPath = value.trim();
    if (parsedPath.startsWith("http://") || parsedPath.startsWith("https://")) {
      try {
        const parsed = new URL(parsedPath);
        if (parsed.origin === requestOrigin) {
          parsedPath = parsed.pathname;
        }
      } catch {
        // Invalid URL handled below by !safeTarget
      }
    }

    const isSafeAuthPath = parsedPath === "/login" || parsedPath === "/register";
    if (!safeTarget && !isSafeAuthPath) {
      return {
        action: "OPEN_REDIRECT_ATTEMPT",
        message: `Akses diblokir oleh WAF: Percobaan Open Redirect pada parameter '${key}'`,
        severity: "ALERT",
        status: 403,
        clientError: "Parameter redirect tidak valid atau mengarah ke luar domain.",
        metadata: { param: key, value: value.slice(0, 150) },
      };
    }
  }

  return null;
}
