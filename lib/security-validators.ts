/**
 * Utilitas validasi dan sanitasi input & URL sesuai OWASP Top 10:
 * - A01: Broken Access Control (Open Redirect & ID/Param validation)
 * - A03: Injection (XSS / Control-char / CRLF / Null-byte neutralization)
 * - A04: Insecure Design (Length limits & strict allowlist formats)
 *
 * Aman dijalankan di Edge Runtime (middleware) maupun Node.js (API/Server Actions) & Client.
 */

const CONTROL_CHARS_REGEX = /[\u0000-\u001F\u007F]/g;
const DANGEROUS_SCHEME_REGEX = /^(javascript|data|vbscript|file|blob):/i;
const USERNAME_REGEX = /^[a-zA-Z0-9_.-]{3,32}$/;
const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{4,64}$/;
const EMAIL_REGEX = /^[^\s@<>()\[\]\\,;:\s@"]+@[^\s@<>()\[\]\\,;:\s@"]+\.[^\s@<>()\[\]\\,;:\s@"]{2,}$/;
const PHONE_REGEX = /^[0-9+\-\s()]{8,20}$/;
const POSTAL_CODE_REGEX = /^[0-9]{4,10}$/;

/**
 * Membersihkan teks biasa dari karakter kontrol, tag HTML sudut (< >), dan membatasi panjang.
 */
export function sanitizePlainText(input: unknown, maxLength = 200): string {
  if (typeof input !== "string") return "";
  return input
    .replace(CONTROL_CHARS_REGEX, "")
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

/**
 * Decode URI secara aman tanpa melempar URIError.
 * Mengembalikan null jika encoding rusak/malformed.
 */
export function safeDecodeUri(raw: string): string | null {
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

/**
 * Decode berulang (maks 2 kali) untuk mendeteksi double-encoding bypass pada URL/query.
 */
export function safeDecodeRecursive(raw: string): { decoded: string; malformed: boolean } {
  const first = safeDecodeUri(raw);
  if (first === null) return { decoded: raw, malformed: true };
  const second = safeDecodeUri(first);
  if (second === null) return { decoded: first, malformed: true };
  return { decoded: second, malformed: false };
}

/**
 * Validasi ketat callbackUrl / redirect path agar hanya mengizinkan path relatif internal yang aman
 * (atau URL dengan origin identik jika allowedOrigin diberikan, lalu dikonversi ke path relatif).
 * Mencegah Open Redirect (//evil.com, /\evil.com, https://evil.com, /@evil.com, %2f%2fevil.com).
 */
export function sanitizeCallbackUrl(
  raw: string | null | undefined,
  allowedOrigin?: string | null
): string | null {
  if (!raw || typeof raw !== "string") return null;
  let trimmed = raw.trim();
  if (!trimmed || trimmed.length > 512) return null;
  if (CONTROL_CHARS_REGEX.test(trimmed)) return null;

  // Jika merupakan URL penuh same-origin (misal dihasilkan oleh NextAuth signIn/signOut), ekstrak path relatifnya
  if (allowedOrigin && (trimmed.startsWith("http://") || trimmed.startsWith("https://"))) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.origin !== allowedOrigin || parsed.username || parsed.password) {
        return null;
      }
      trimmed = `${parsed.pathname}${parsed.search}`;
    } catch {
      return null;
    }
  }

  if (trimmed.length > 256) return null;

  const { decoded, malformed } = safeDecodeRecursive(trimmed);
  if (malformed) return null;
  if (CONTROL_CHARS_REGEX.test(decoded)) return null;

  for (const candidate of [trimmed, decoded]) {
    if (!candidate.startsWith("/")) return null;
    if (candidate.startsWith("//") || candidate.startsWith("/\\")) return null;
    if (candidate.includes("\\") || candidate.includes("@")) return null;
    if (DANGEROUS_SCHEME_REGEX.test(candidate.slice(1))) return null;
  }

  if (
    trimmed.startsWith("/login") ||
    trimmed.startsWith("/register") ||
    decoded.startsWith("/login") ||
    decoded.startsWith("/register")
  ) {
    return null;
  }

  return trimmed;
}

/**
 * Mengembalikan path home default untuk setiap role.
 */
export function getRoleHomePath(role?: string | null): string {
  switch (role) {
    case "PETANI":
      return "/petani";
    case "HUB":
      return "/hub";
    case "RESTAURANT":
      return "/restoran";
    case "PEMBELI":
      return "/menu";
    case "ADMIN":
      return "/admin";
    default:
      return "/";
  }
}

/**
 * Memastikan callbackUrl kompatibel dengan role pengguna yang baru login
 * agar tidak memicu redirect loop / halaman 403 setelah ganti akun.
 */
export function isCallbackAllowedForRole(
  callbackPath: string,
  role?: string | null
): boolean {
  if (!callbackPath || !callbackPath.startsWith("/")) return false;
  const pathOnly = callbackPath.split("?")[0];

  if (pathOnly === "/petani" || pathOnly.startsWith("/petani/")) return role === "PETANI";
  if (pathOnly === "/hub" || pathOnly.startsWith("/hub/")) return role === "HUB";
  if (pathOnly === "/restoran" || pathOnly.startsWith("/restoran/")) return role === "RESTAURANT";
  if (pathOnly === "/admin" || pathOnly.startsWith("/admin/")) return role === "ADMIN";
  if (pathOnly === "/menu" || pathOnly.startsWith("/menu/")) {
    return role === "PEMBELI" || role === "RESTAURANT" || role === "ADMIN";
  }
  return pathOnly === "/";
}

export function isValidUsername(username: string): boolean {
  return USERNAME_REGEX.test(username);
}

export function isValidEntityId(id: string): boolean {
  return SAFE_ID_REGEX.test(id);
}

export function isValidEmail(email: string): boolean {
  return email.length <= 120 && EMAIL_REGEX.test(email);
}

export function isValidPhone(phone: string): boolean {
  return PHONE_REGEX.test(phone);
}

export function isValidPostalCode(postalCode: string): boolean {
  return POSTAL_CODE_REGEX.test(postalCode);
}

/**
 * Validasi Origin HTTP secara ketat (exact match terhadap host atau NEXTAUTH_URL).
 * Mencegah Cross-Origin Request Forgery & bypass substring/wildcard domain.
 */
export function isAllowedRequestOrigin(
  origin: string | null,
  host: string,
  isDev = process.env.NODE_ENV !== "production"
): boolean {
  if (!origin) return true;
  try {
    const parsedOrigin = new URL(origin);
    const normalizedHost = host.toLowerCase();
    if (normalizedHost && parsedOrigin.host.toLowerCase() === normalizedHost) {
      return true;
    }
    if (process.env.NEXTAUTH_URL) {
      const expected = new URL(process.env.NEXTAUTH_URL);
      if (parsedOrigin.origin === expected.origin) {
        return true;
      }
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
}
