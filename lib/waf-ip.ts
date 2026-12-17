/**
 * Utilitas Ekstraksi & Validasi IP Klien yang Akurat menggunakan Header IP Terkunci Platform.
 *
 * Prioritas Header (Anti-Spoofing):
 * 1. `cf-connecting-ip` — Jika `TRUST_CLOUDFLARE_IP=true` (Cloudflare di depan Vercel/origin).
 * 2. `x-real-ip` — Header terkunci bawaan Vercel Edge Network yang menimpa header dari klien.
 * 3. `cf-connecting-ip` — Header terkunci bawaan Cloudflare (jika menggunakan Cloudflare).
 * 4. `x-vercel-forwarded-for` — Header terkunci cadangan bawaan Vercel.
 * 5. Fallback `x-forwarded-for` HANYA di luar production (local dev) dan mengambil IP paling kanan
 *    (bukan nilai pertama/paling kiri yang mudah dipalsukan klien).
 *
 * Aman dijalankan di Edge Runtime (middleware), Node.js (API/Server Actions), maupun Client Component.
 */

const IPV4_REGEX =
  /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/;
const IPV6_REGEX = /^[0-9a-fA-F:]{2,45}$/;

type HeaderSource =
  | Request
  | Headers
  | Record<string, string | string[] | undefined>
  | null
  | undefined;

/**
 * Normalisasi string IP mentah:
 * - Menghapus label tambahan seperti " (Simulated Attacker IP)"
 * - Menghapus prefix IPv4-mapped IPv6 ("::ffff:")
 * - Menghapus port jika ada pada IPv4 ("103.53.20.241:54321" -> "103.53.20.241")
 */
export function normalizeIpAddress(raw: string | null | undefined): string {
  if (!raw || typeof raw !== "string") return "";

  let cleaned = raw.split(",")[0]?.trim() || "";
  // Jika ada teks keterangan tambahan di belakang spasi (mis. hasil simulasi WAF)
  if (cleaned.includes(" ")) {
    cleaned = cleaned.split(/\s+/)[0].trim();
  }
  // Hapus kurung siku pada IPv6 "[::1]:3000"
  if (cleaned.startsWith("[")) {
    const endBracket = cleaned.indexOf("]");
    if (endBracket > 1) {
      cleaned = cleaned.slice(1, endBracket);
    }
  }
  // Hapus prefix IPv4-mapped IPv6
  if (cleaned.toLowerCase().startsWith("::ffff:")) {
    cleaned = cleaned.slice(7);
  }
  // Hapus port pada IPv4 (hanya jika hanya ada 1 tanda titik dua)
  const colonParts = cleaned.split(":");
  if (colonParts.length === 2 && IPV4_REGEX.test(colonParts[0])) {
    cleaned = colonParts[0];
  }

  return cleaned.trim().toLowerCase();
}

/**
 * Validasi format alamat IPv4 atau IPv6 yang sah.
 */
export function isValidIpAddress(raw: string | null | undefined): boolean {
  const ip = normalizeIpAddress(raw);
  if (!ip) return false;
  if (IPV4_REGEX.test(ip)) return true;
  if (ip.includes(":") && IPV6_REGEX.test(ip)) return true;
  return false;
}

/**
 * Cek apakah IP merupakan alamat lokal/loopback agar sistem tidak memblokir dirinya sendiri.
 */
export function isLoopbackIp(raw: string | null | undefined): boolean {
  const ip = normalizeIpAddress(raw);
  return (
    !ip ||
    ip === "127.0.0.1" ||
    ip === "::1" ||
    ip === "0.0.0.0" ||
    ip === "localhost"
  );
}

/**
 * Ekstrak alamat IP klien yang akurat menggunakan header IP terkunci platform
 * (`x-real-ip` bawaan Vercel atau `cf-connecting-ip` bawaan Cloudflare),
 * bukan sekadar nilai pertama `x-forwarded-for` yang mudah dipalsukan klien.
 */
export function extractClientIp(source?: HeaderSource): string {
  if (!source) return "127.0.0.1";

  const getHeader = (key: string): string | null => {
    if (typeof Request !== "undefined" && source instanceof Request) {
      return source.headers.get(key);
    }
    if (typeof (source as Headers).get === "function") {
      return (source as Headers).get(key);
    }
    const record = source as Record<string, string | string[] | undefined>;
    const val = record[key] ?? record[key.toLowerCase()];
    if (Array.isArray(val)) return val[0] || null;
    return typeof val === "string" ? val : null;
  };

  const trustCloudflareFirst = process.env.TRUST_CLOUDFLARE_IP === "true";
  const platformHeaders = trustCloudflareFirst
    ? ["cf-connecting-ip", "x-real-ip", "x-vercel-forwarded-for"]
    : ["x-real-ip", "cf-connecting-ip", "x-vercel-forwarded-for"];

  // 1. Prioritaskan header IP yang terkunci oleh platform (Vercel / Cloudflare)
  for (const headerName of platformHeaders) {
    const candidate = normalizeIpAddress(getHeader(headerName));
    if (candidate && isValidIpAddress(candidate)) {
      return candidate;
    }
  }

  // 2. Jangan percaya nilai pertama x-forwarded-for di production (rentan IP spoofing).
  // Hanya gunakan fallback x-forwarded-for pada local development (mengambil entri paling kanan).
  if (process.env.NODE_ENV !== "production") {
    const forwardedFor = getHeader("x-forwarded-for");
    if (forwardedFor) {
      const parts = forwardedFor
        .split(",")
        .map((part) => normalizeIpAddress(part))
        .filter((ip) => ip && isValidIpAddress(ip));
      if (parts.length > 0) {
        return parts[parts.length - 1];
      }
    }
  }

  return "127.0.0.1";
}
