import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { prisma } from "@/lib/prisma";
import { logWafEvent } from "@/lib/system-logger";
import { blockIpAddress, unblockIpAddress } from "@/lib/waf-blacklist";
import {
  extractClientIp,
  isLoopbackIp,
  isValidIpAddress,
  normalizeIpAddress,
} from "@/lib/waf-ip";
import { sanitizePlainText } from "@/lib/security-validators";

async function requireAdmin() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || session.user.role !== "ADMIN") {
    return null;
  }

  // Verifikasi ulang role langsung ke DB agar pencabutan role Admin berlaku instan
  const dbUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, role: true },
  });
  if (!dbUser || dbUser.role !== "ADMIN") {
    return null;
  }

  return session;
}

/**
 * GET /api/waf/block-ip
 * Mengambil daftar alamat IP pada tabel blocked_ips untuk Dashboard Admin.
 */
export async function GET() {
  try {
    const session = await requireAdmin();
    if (!session) {
      return NextResponse.json(
        { success: false, message: "Akses ditolak: Hanya Administrator yang diizinkan." },
        { status: 403 }
      );
    }

    const blockedIps = await prisma.blockedIp.findMany({
      where: { isActive: true },
      orderBy: { updatedAt: "desc" },
      include: {
        blockedBy: {
          select: { name: true, username: true },
        },
      },
    });

    const now = Date.now();
    const activeList = blockedIps
      .filter((item) => !item.expiresAt || item.expiresAt.getTime() > now)
      .map((item) => ({
        ...item,
        expiresAt: item.expiresAt ? item.expiresAt.toISOString() : null,
        createdAt: item.createdAt.toISOString(),
        updatedAt: item.updatedAt.toISOString(),
      }));

    return NextResponse.json({
      success: true,
      blockedIps: activeList,
    });
  } catch (err) {
    console.error("[WAF Block-IP GET Error]:", err);
    return NextResponse.json(
      { success: false, message: "Gagal memuat daftar hitam IP WAF." },
      { status: 500 }
    );
  }
}

/**
 * POST /api/waf/block-ip
 * Memasukkan alamat IP ke daftar blokir WAF (tabel blocked_ips + Redis) secara instan tanpa re-deploy.
 */
export async function POST(request: Request) {
  try {
    const session = await requireAdmin();
    if (!session) {
      return NextResponse.json(
        { success: false, message: "Akses ditolak: Hanya Administrator yang diizinkan." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const rawIp = typeof body?.ipAddress === "string" ? body.ipAddress : "";
    const ip = normalizeIpAddress(rawIp);

    if (!ip || !isValidIpAddress(ip)) {
      return NextResponse.json(
        { success: false, message: "Format alamat IP tidak valid (gunakan IPv4 atau IPv6 yang sah)." },
        { status: 400 }
      );
    }

    if (isLoopbackIp(ip)) {
      return NextResponse.json(
        { success: false, message: "IP lokal/loopback (127.0.0.1 / ::1) tidak boleh diblokir." },
        { status: 400 }
      );
    }

    // Cegah admin memblokir IP-nya sendiri secara tidak sengaja agar tidak terkunci dari dashboard
    const adminCurrentIp = extractClientIp(request.headers);
    if (!isLoopbackIp(adminCurrentIp) && ip === adminCurrentIp) {
      return NextResponse.json(
        {
          success: false,
          message: `IP ${ip} adalah alamat IP aktif Anda saat ini. Pemblokiran dibatalkan agar Anda tidak terkunci dari Dashboard Admin.`,
        },
        { status: 400 }
      );
    }

    const reason =
      sanitizePlainText(body?.reason, 280) ||
      `Diblokir manual oleh Admin '${session.user.username}' melalui Inspeksi Log WAF`;
    const actionType = body?.actionType ? sanitizePlainText(body.actionType, 80) : "MANUAL_ADMIN_BLOCK";
    const parsedDuration =
      body?.durationHours !== undefined && body?.durationHours !== null && body?.durationHours !== ""
        ? Number(body.durationHours)
        : null;
    const durationHours =
      parsedDuration !== null && Number.isFinite(parsedDuration) && parsedDuration > 0
        ? Math.min(parsedDuration, 24 * 365)
        : null;

    const record = await blockIpAddress({
      ipAddress: ip,
      reason,
      source: "MANUAL",
      actionType,
      blockedById: session.user.id,
      durationHours,
    });

    await logWafEvent({
      severity: "ALERT",
      action: "ADMIN_BLOCK_IP",
      message: `Admin '${session.user.username}' memblokir IP ${ip} pada daftar hitam WAF.${
        durationHours ? ` (Durasi: ${durationHours} jam)` : " (Permanen)"
      }`,
      endpoint: "/api/waf/block-ip",
      method: "POST",
      ipAddress: ip,
      userId: session.user.id,
      metadata: {
        blockedIp: ip,
        reason,
        actionType,
        durationHours: durationHours ?? "PERMANENT",
        blockedBy: session.user.username,
      },
    });

    return NextResponse.json({
      success: true,
      message: `IP ${ip} berhasil dimasukkan ke daftar blokir WAF!`,
      blockedIp: {
        ...record,
        expiresAt: record.expiresAt ? record.expiresAt.toISOString() : null,
        createdAt: record.createdAt.toISOString(),
        updatedAt: record.updatedAt.toISOString(),
      },
    });
  } catch (err) {
    console.error("[WAF Block-IP POST Error]:", err);
    const msg = err instanceof Error ? err.message : "Gagal memblokir alamat IP.";
    return NextResponse.json({ success: false, message: msg }, { status: 500 });
  }
}

/**
 * DELETE /api/waf/block-ip
 * Mencabut blokir alamat IP dari daftar hitam WAF.
 */
export async function DELETE(request: Request) {
  try {
    const session = await requireAdmin();
    if (!session) {
      return NextResponse.json(
        { success: false, message: "Akses ditolak: Hanya Administrator yang diizinkan." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    let id = searchParams.get("id") || undefined;
    let ipAddress = searchParams.get("ip") || undefined;

    if (!id && !ipAddress) {
      try {
        const body = await request.json();
        id = typeof body?.id === "string" ? body.id : undefined;
        ipAddress = typeof body?.ipAddress === "string" ? body.ipAddress : undefined;
      } catch {}
    }

    if (!id && !ipAddress) {
      return NextResponse.json(
        { success: false, message: "Parameter id atau ipAddress wajib disertakan." },
        { status: 400 }
      );
    }

    const removedIp = await unblockIpAddress({ id, ipAddress });
    if (!removedIp) {
      return NextResponse.json(
        { success: false, message: "Alamat IP tidak ditemukan dalam daftar blokir." },
        { status: 404 }
      );
    }

    await logWafEvent({
      severity: "INFO",
      action: "ADMIN_UNBLOCK_IP",
      message: `Admin '${session.user.username}' mencabut blokir IP ${removedIp} dari daftar hitam WAF.`,
      endpoint: "/api/waf/block-ip",
      method: "DELETE",
      ipAddress: removedIp,
      userId: session.user.id,
      metadata: {
        unblockedIp: removedIp,
        unblockedBy: session.user.username,
      },
    });

    return NextResponse.json({
      success: true,
      message: `Blokir untuk IP ${removedIp} berhasil dicabut.`,
      unblockedIp: removedIp,
    });
  } catch (err) {
    console.error("[WAF Block-IP DELETE Error]:", err);
    return NextResponse.json(
      { success: false, message: "Gagal mencabut blokir IP." },
      { status: 500 }
    );
  }
}
