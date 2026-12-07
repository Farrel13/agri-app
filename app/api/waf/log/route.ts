import crypto from "crypto";
import { NextResponse } from "next/server";
import { logWafEvent } from "@/lib/system-logger";
import { evaluateAutoBan } from "@/lib/waf-blacklist";
import { normalizeIpAddress } from "@/lib/waf-ip";
import { sanitizePlainText } from "@/lib/security-validators";
import type { LogSeverity } from "@prisma/client";

const ALLOWED_SEVERITIES: LogSeverity[] = ["INFO", "WARN", "ALERT", "CRITICAL"];

function verifyInternalWafSignature(
  ts: string | null,
  sig: string | null,
  action: string,
  endpoint: string,
  ipAddress: string,
  severity: string
): boolean {
  const secret = process.env.NEXTAUTH_SECRET || "";
  if (!secret || !ts || !sig) return false;

  const tsNum = Number(ts);
  if (!Number.isFinite(tsNum) || Math.abs(Date.now() - tsNum) > 60 * 1000) {
    return false;
  }

  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${ts}:${action}:${endpoint}:${ipAddress}:${severity}`)
    .digest("hex");

  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expectedBuf.length) return false;

  return crypto.timingSafeEqual(sigBuf, expectedBuf);
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const rawAction = String(body?.action || "WAF_THREAT_BLOCKED");
    const rawEndpoint = body?.endpoint ? String(body.endpoint) : "";
    const rawSeverityStr = String(body?.severity || "WARN");
    const rawIpStr = body?.ipAddress ? String(body.ipAddress) : "";

    const ts = request.headers.get("x-waf-ts");
    const sig = request.headers.get("x-waf-sig");

    if (!verifyInternalWafSignature(ts, sig, rawAction, rawEndpoint, rawIpStr, rawSeverityStr)) {
      return NextResponse.json(
        { success: false, error: "Akses ditolak: Signature internal WAF tidak valid." },
        { status: 403 }
      );
    }

    const rawSeverity = rawSeverityStr.toUpperCase() as LogSeverity;
    const severity: LogSeverity = ALLOWED_SEVERITIES.includes(rawSeverity) ? rawSeverity : "WARN";

    const sanitizedAction = sanitizePlainText(rawAction, 80) || "WAF_THREAT_BLOCKED";
    const sanitizedEndpoint = rawEndpoint ? sanitizePlainText(rawEndpoint, 200) : null;
    const rawIp = body?.ipAddress ? sanitizePlainText(body.ipAddress, 64) : null;
    const normalizedIp = rawIp ? normalizeIpAddress(rawIp) || rawIp : null;
    const sanitizedUserAgent = body?.userAgent ? sanitizePlainText(body.userAgent, 250) : null;

    const logged = await logWafEvent({
      severity,
      action: sanitizedAction,
      message:
        sanitizePlainText(body?.message, 300) || "Ancaman keamanan diblokir oleh sistem WAF",
      endpoint: sanitizedEndpoint,
      method: body?.method ? sanitizePlainText(body.method, 16) : null,
      ipAddress: normalizedIp,
      userAgent: sanitizedUserAgent,
      metadata: typeof body?.metadata === "object" && body?.metadata !== null ? body.metadata : {},
    });

    // Evaluasi Auto-Ban otomatis pada aksi kritis (mis. UNAUTHORIZED_ADMIN_ACCESS berulang)
    const autoBanResult = await evaluateAutoBan({
      ipAddress: normalizedIp,
      action: sanitizedAction,
      endpoint: sanitizedEndpoint,
      userAgent: sanitizedUserAgent,
    });

    return NextResponse.json({
      success: true,
      logId: logged?.id,
      autoBanned: autoBanResult.autoBanned,
      blockedIp: autoBanResult.autoBanned ? autoBanResult.ipAddress : null,
    });
  } catch (err) {
    console.error("[WAF API Log Error]:", err);
    return NextResponse.json({ success: false, error: "Gagal mencatat log WAF" }, { status: 500 });
  }
}
