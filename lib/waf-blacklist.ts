import { Redis } from "@upstash/redis";
import { prisma } from "./prisma";
import { logWafEvent } from "./system-logger";
import { isLoopbackIp, isValidIpAddress, normalizeIpAddress } from "./waf-ip";
import { sanitizePlainText } from "./security-validators";

// ==========================================
// KONFIGURASI KEBIJAKAN AUTO-BAN WAF
// ==========================================
export const WAF_AUTO_BAN_CONFIG = {
  /** Jendela waktu pengamatan percobaan berulang (menit) */
  windowMinutes: 5,
  /** Durasi default auto-ban (jam) */
  durationHours: 24,
  /**
   * Ambang batas (N kali dalam windowMinutes) per aksi kritis untuk memicu Auto-Ban otomatis.
   * UNAUTHORIZED_ADMIN_ACCESS: 3 kali dalam 5 menit agar admin dengan sesi kadaluarsa tetap aman ke /login,
   * namun percobaan probing/brute-force langsung di-auto-ban.
   */
  thresholds: {
    UNAUTHORIZED_ADMIN_ACCESS: 3,
    SQL_INJECTION_DETECTED: 3,
    PATH_TRAVERSAL_ATTACK: 3,
    SENSITIVE_FILE_PROBE: 3,
    CRLF_OR_NULL_BYTE_INJECTION: 2,
    AUTH_BRUTE_FORCE_BLOCKED: 3,
  } as Record<string, number>,
};

const REDIS_BLOCK_KEY_PREFIX = "waf:blocked_ip:";

const redisUrl =
  process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const redisToken =
  process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;

const redis =
  redisUrl && redisToken
    ? new Redis({
        url: redisUrl,
        token: redisToken,
      })
    : null;

export interface BlockedIpCheckResult {
  blocked: boolean;
  ipAddress: string;
  reason?: string;
  source?: string;
  expiresAt?: string | null;
}

export interface BlockIpParams {
  ipAddress: string;
  reason: string;
  source?: "MANUAL" | "AUTO_BAN";
  actionType?: string | null;
  blockedById?: string | null;
  durationHours?: number | null; // null / undefined = permanen
}

function getRedisBlockKey(ip: string) {
  return `${REDIS_BLOCK_KEY_PREFIX}${ip}`;
}

/**
 * Sinkronisasi status blokir IP ke Upstash Redis (jika dikonfigurasi) untuk pembacaan cepat di Edge.
 */
async function syncBlockToRedis(
  ip: string,
  payload: { reason: string; source: string; expiresAt: string | null },
  ttlSeconds?: number | null
) {
  if (!redis) return;
  try {
    const key = getRedisBlockKey(ip);
    if (ttlSeconds && ttlSeconds > 0) {
      await redis.set(key, payload, { ex: Math.ceil(ttlSeconds) });
    } else {
      await redis.set(key, payload);
    }
  } catch (err) {
    console.warn("[WAF Blacklist] Gagal sinkronisasi blokir IP ke Redis:", err);
  }
}

async function removeBlockFromRedis(ip: string) {
  if (!redis) return;
  try {
    await redis.del(getRedisBlockKey(ip));
  } catch (err) {
    console.warn("[WAF Blacklist] Gagal menghapus blokir IP dari Redis:", err);
  }
}

/**
 * Query cepat apakah sebuah IP sedang masuk daftar hitam (blocked_ips / Redis).
 */
export async function checkIpBlocked(rawIp: string): Promise<BlockedIpCheckResult> {
  const ip = normalizeIpAddress(rawIp);
  if (!ip || !isValidIpAddress(ip) || isLoopbackIp(ip)) {
    return { blocked: false, ipAddress: ip };
  }

  // 1. Cek Redis terlebih dahulu jika tersedia
  if (redis) {
    try {
      const cached = await redis.get<{
        reason?: string;
        source?: string;
        expiresAt?: string | null;
      }>(getRedisBlockKey(ip));
      if (cached) {
        if (!cached.expiresAt || new Date(cached.expiresAt).getTime() > Date.now()) {
          return {
            blocked: true,
            ipAddress: ip,
            reason: cached.reason || "IP masuk dalam daftar hitam WAF.",
            source: cached.source || "MANUAL",
            expiresAt: cached.expiresAt || null,
          };
        }
      }
    } catch (err) {
      console.warn("[WAF Blacklist] Fallback ke PostgreSQL karena Redis error:", err);
    }
  }

  // 2. Cek tabel blocked_ips di PostgreSQL (unique index lookup)
  try {
    const record = await prisma.blockedIp.findUnique({
      where: { ipAddress: ip },
      select: {
        id: true,
        ipAddress: true,
        reason: true,
        source: true,
        isActive: true,
        expiresAt: true,
      },
    });

    if (!record || !record.isActive) {
      return { blocked: false, ipAddress: ip };
    }

    // Jika sudah melewati expiresAt, nonaktifkan otomatis
    if (record.expiresAt && record.expiresAt.getTime() <= Date.now()) {
      await prisma.blockedIp
        .update({
          where: { id: record.id },
          data: { isActive: false },
        })
        .catch(() => {});
      await removeBlockFromRedis(ip);
      return { blocked: false, ipAddress: ip };
    }

    // Catat hit attempt secara non-blocking
    prisma.blockedIp
      .update({
        where: { id: record.id },
        data: { hitCount: { increment: 1 } },
      })
      .catch(() => {});

    // Hangatkan Redis bila dikonfigurasi
    const remainingSec = record.expiresAt
      ? Math.max(1, Math.floor((record.expiresAt.getTime() - Date.now()) / 1000))
      : null;
    syncBlockToRedis(
      ip,
      {
        reason: record.reason,
        source: record.source,
        expiresAt: record.expiresAt ? record.expiresAt.toISOString() : null,
      },
      remainingSec
    ).catch(() => {});

    return {
      blocked: true,
      ipAddress: ip,
      reason: record.reason,
      source: record.source,
      expiresAt: record.expiresAt ? record.expiresAt.toISOString() : null,
    };
  } catch (err) {
    console.error("[WAF Blacklist] Gagal query blocked_ips:", err);
    return { blocked: false, ipAddress: ip };
  }
}

/**
 * Memasukkan atau memperbarui alamat IP ke tabel blocked_ips (dan Redis jika aktif).
 */
export async function blockIpAddress({
  ipAddress,
  reason,
  source = "MANUAL",
  actionType = null,
  blockedById = null,
  durationHours = null,
}: BlockIpParams) {
  const ip = normalizeIpAddress(ipAddress);
  if (!ip || !isValidIpAddress(ip)) {
    throw new Error("Format alamat IP tidak valid.");
  }
  if (isLoopbackIp(ip)) {
    throw new Error("Alamat IP lokal/loopback (127.0.0.1 / ::1) tidak dapat diblokir.");
  }

  const safeReason =
    sanitizePlainText(reason, 280) || "Diblokir oleh Administrator melalui WAF";
  const safeAction = actionType ? sanitizePlainText(actionType, 80) : null;
  const expiresAt =
    typeof durationHours === "number" && Number.isFinite(durationHours) && durationHours > 0
      ? new Date(Date.now() + durationHours * 60 * 60 * 1000)
      : null;

  const record = await prisma.blockedIp.upsert({
    where: { ipAddress: ip },
    create: {
      ipAddress: ip,
      reason: safeReason,
      source,
      actionType: safeAction,
      isActive: true,
      hitCount: 1,
      expiresAt,
      blockedById,
    },
    update: {
      reason: safeReason,
      source,
      actionType: safeAction,
      isActive: true,
      expiresAt,
      blockedById: blockedById ?? undefined,
      hitCount: { increment: 1 },
    },
    include: {
      blockedBy: {
        select: { name: true, username: true },
      },
    },
  });

  const ttlSeconds = expiresAt
    ? Math.max(1, Math.floor((expiresAt.getTime() - Date.now()) / 1000))
    : null;

  await syncBlockToRedis(
    ip,
    {
      reason: record.reason,
      source: record.source,
      expiresAt: record.expiresAt ? record.expiresAt.toISOString() : null,
    },
    ttlSeconds
  );

  return record;
}

/**
 * Mencabut blokir IP dari tabel blocked_ips dan Redis.
 */
export async function unblockIpAddress(ipOrId: { id?: string; ipAddress?: string }) {
  let targetIp: string | null = null;

  if (ipOrId.id) {
    const existing = await prisma.blockedIp.findUnique({
      where: { id: ipOrId.id },
      select: { id: true, ipAddress: true },
    });
    if (!existing) {
      return null;
    }
    targetIp = existing.ipAddress;
    await prisma.blockedIp.delete({ where: { id: existing.id } });
  } else if (ipOrId.ipAddress) {
    const ip = normalizeIpAddress(ipOrId.ipAddress);
    if (!ip) return null;
    const existing = await prisma.blockedIp.findUnique({
      where: { ipAddress: ip },
      select: { id: true, ipAddress: true },
    });
    if (!existing) {
      return null;
    }
    targetIp = existing.ipAddress;
    await prisma.blockedIp.delete({ where: { id: existing.id } });
  }

  if (targetIp) {
    await removeBlockFromRedis(targetIp);
  }

  return targetIp;
}

/**
 * Evaluasi Auto-Ban otomatis saat kejadian WAF kritis terjadi (mis. UNAUTHORIZED_ADMIN_ACCESS).
 * Jika aksi kritis dari IP yang sama mencapai ambang batas N kali dalam windowMinutes,
 * IP otomatis dimasukkan ke daftar hitam blocked_ips (dan Redis).
 */
export async function evaluateAutoBan(params: {
  ipAddress?: string | null;
  action: string;
  endpoint?: string | null;
  userAgent?: string | null;
}): Promise<{ autoBanned: boolean; ipAddress?: string; count?: number; threshold?: number }> {
  const { action, endpoint, userAgent } = params;
  const threshold = WAF_AUTO_BAN_CONFIG.thresholds[action];
  if (!threshold) {
    return { autoBanned: false };
  }

  // Jangan auto-ban log hasil simulator pengujian admin
  if (params.ipAddress && params.ipAddress.includes("Simulated")) {
    return { autoBanned: false };
  }

  const ip = normalizeIpAddress(params.ipAddress);
  if (!ip || !isValidIpAddress(ip) || isLoopbackIp(ip)) {
    return { autoBanned: false };
  }

  const windowStart = new Date(
    Date.now() - WAF_AUTO_BAN_CONFIG.windowMinutes * 60 * 1000
  );

  try {
    const recentCount = await prisma.systemLog.count({
      where: {
        type: "WAF",
        action,
        ipAddress: ip,
        createdAt: { gte: windowStart },
      },
    });

    if (recentCount < threshold) {
      return { autoBanned: false, ipAddress: ip, count: recentCount, threshold };
    }

    // Cek apakah IP sudah diblokir aktif sebelumnya agar tidak spam log auto-ban
    const existing = await prisma.blockedIp.findUnique({
      where: { ipAddress: ip },
      select: { isActive: true, expiresAt: true },
    });
    const alreadyActive =
      Boolean(existing?.isActive) &&
      (!existing?.expiresAt || existing.expiresAt.getTime() > Date.now());

    const reason = `Auto-Ban WAF: Terdeteksi ${recentCount}x aksi kritis '${action}' dalam ${WAF_AUTO_BAN_CONFIG.windowMinutes} menit terakhir.`;

    await blockIpAddress({
      ipAddress: ip,
      reason,
      source: "AUTO_BAN",
      actionType: action,
      durationHours: WAF_AUTO_BAN_CONFIG.durationHours,
    });

    if (!alreadyActive) {
      await logWafEvent({
        severity: "CRITICAL",
        action: "WAF_IP_AUTO_BANNED",
        message: `IP ${ip} otomatis dimasukkan ke daftar hitam (Auto-Ban ${WAF_AUTO_BAN_CONFIG.durationHours} jam) akibat ${recentCount}x ${action}.`,
        endpoint: endpoint || null,
        method: "WAF",
        ipAddress: ip,
        userAgent: userAgent || null,
        metadata: {
          triggerAction: action,
          hitCountInWindow: recentCount,
          threshold,
          windowMinutes: WAF_AUTO_BAN_CONFIG.windowMinutes,
          banDurationHours: WAF_AUTO_BAN_CONFIG.durationHours,
        },
      });
    }

    return { autoBanned: true, ipAddress: ip, count: recentCount, threshold };
  } catch (err) {
    console.error("[WAF Auto-Ban] Gagal mengevaluasi auto-ban:", err);
    return { autoBanned: false };
  }
}
