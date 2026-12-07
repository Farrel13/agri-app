/**
 * Utilitas Ekstraksi & Validasi IP Klien yang Akurat untuk Vercel Edge & Reverse Proxy.
 *
 * Prioritas Header (Anti-Spoofing di Vercel):
 * 1. `x-real-ip` — Ditimpa langsung oleh Vercel Edge Network dengan IP klien asli.
 * 2. Indeks pertama dari `x-forwarded-for` — Ditimpa oleh Vercel Edge dengan IP klien asli di posisi paling kiri.
 * 3. Fallback `x-vercel-forwarded-for` / `cf-connecting-ip` (untuk kompatibilitas proxy/CDN tambahan).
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
 * Ekstrak alamat IP klien yang akurat menggunakan header Vercel (`x-real-ip` atau indeks pertama `x-forwarded-for`).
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

  // 1. Prioritaskan x-real-ip (ditimpa langsung oleh Vercel Edge, anti-spoofing)
  const realIp = normalizeIpAddress(getHeader("x-real-ip"));
  if (realIp && isValidIpAddress(realIp)) {
    return realIp;
  }

  // 2. Indeks pertama dari x-forwarded-for (ditimpa oleh Vercel Edge di posisi paling kiri)
  const forwardedFor = getHeader("x-forwarded-for");
  if (forwardedFor) {
    const firstForwarded = normalizeIpAddress(forwardedFor.split(",")[0]);
    if (firstForwarded && isValidIpAddress(firstForwarded)) {
      return firstForwarded;
    }
  }

  // 3. Fallback header proxy cloud lain jika tersedia
  const vercelForwarded = normalizeIpAddress(getHeader("x-vercel-forwarded-for"));
  if (vercelForwarded && isValidIpAddress(vercelForwarded)) {
    return vercelForwarded;
  }

  const cfIp = normalizeIpAddress(getHeader("cf-connecting-ip"));
  if (cfIp && isValidIpAddress(cfIp)) {
    return cfIp;
  }

  return "127.0.0.1";
}
