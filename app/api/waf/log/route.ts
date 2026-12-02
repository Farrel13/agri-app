import crypto from "crypto";
import { NextResponse } from "next/server";
import { logWafEvent } from "@/lib/system-logger";
import { sanitizePlainText } from "@/lib/security-validators";
import type { LogSeverity } from "@prisma/client";

const ALLOWED_SEVERITIES: LogSeverity[] = ["INFO", "WARN", "ALERT", "CRITICAL"];

function verifyInternalWafSignature(
  ts: string | null,
  sig: string | null,
  action: string,
  endpoint: string
): boolean {
  const secret = process.env.NEXTAUTH_SECRET || "";
  if (!secret || !ts || !sig) return false;

  const tsNum = Number(ts);
  if (!Number.isFinite(tsNum) || Math.abs(Date.now() - tsNum) > 60 * 1000) {
    return false;
  }

  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${ts}:${action}:${endpoint}`)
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

    const ts = request.headers.get("x-waf-ts");
    const sig = request.headers.get("x-waf-sig");

    if (!verifyInternalWafSignature(ts, sig, rawAction, rawEndpoint)) {
      return NextResponse.json(
        { success: false, error: "Akses ditolak: Signature internal WAF tidak valid." },
        { status: 403 }
      );
    }

    const rawSeverity = String(body?.severity || "WARN").toUpperCase() as LogSeverity;
    const severity: LogSeverity = ALLOWED_SEVERITIES.includes(rawSeverity) ? rawSeverity : "WARN";

    const logged = await logWafEvent({
      severity,
      action: sanitizePlainText(rawAction, 80) || "WAF_THREAT_BLOCKED",
      message:
        sanitizePlainText(body?.message, 300) || "Ancaman keamanan diblokir oleh sistem WAF",
      endpoint: rawEndpoint ? sanitizePlainText(rawEndpoint, 200) : null,
      method: body?.method ? sanitizePlainText(body.method, 16) : null,
      ipAddress: body?.ipAddress ? sanitizePlainText(body.ipAddress, 64) : null,
      userAgent: body?.userAgent ? sanitizePlainText(body.userAgent, 250) : null,
      metadata: typeof body?.metadata === "object" && body?.metadata !== null ? body.metadata : {},
    });

    return NextResponse.json({ success: true, logId: logged?.id });
  } catch (err) {
    console.error("[WAF API Log Error]:", err);
    return NextResponse.json({ success: false, error: "Gagal mencatat log WAF" }, { status: 500 });
  }
}
