import { NextResponse } from "next/server";
import { getVerifiedAdminSession } from "@/lib/auth-guard";
import { dbLoadBalancer, prismaPrimary } from "@/lib/prisma";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Admin-only endpoint untuk memeriksa status koneksi Primary DB, Read Replicas,
 * dan metrik circuit breaker / load balancer.
 */
export async function GET(request: Request) {
  const clientIp = getClientIp(request);
  const rateCheck = await checkRateLimit(`health_db_${clientIp}`, 20, 60 * 1000);
  if (!rateCheck.success) {
    return rateLimitResponse();
  }

  let session;
  try {
    session = await getVerifiedAdminSession();
  } catch {
    return NextResponse.json(
      {
        status: "degraded",
        timestamp: new Date().toISOString(),
        error: "Database utama tidak dapat dijangkau saat memverifikasi sesi.",
      },
      {
        status: 503,
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  }

  if (!session) {
    return NextResponse.json(
      { error: "Akses ditolak: Hanya Administrator yang dapat mengakses status database." },
      { status: 403 }
    );
  }

  const health = await dbLoadBalancer.probeClusterHealth(prismaPrimary);
  const statusCode = health.primary.reachable ? 200 : 503;

  return NextResponse.json(
    {
      status: health.primary.reachable ? "ok" : "degraded",
      timestamp: new Date().toISOString(),
      ...health,
    },
    {
      status: statusCode,
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    }
  );
}
