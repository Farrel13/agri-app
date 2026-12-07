import crypto from "crypto";
import { NextResponse } from "next/server";
import { checkIpBlocked } from "@/lib/waf-blacklist";
import { normalizeIpAddress } from "@/lib/waf-ip";

function verifyInternalWafSignature(
  ts: string | null,
  sig: string | null,
  action: string,
  target: string
): boolean {
  const secret = process.env.NEXTAUTH_SECRET || "";
  if (!secret || !ts || !sig) return false;

  const tsNum = Number(ts);
  if (!Number.isFinite(tsNum) || Math.abs(Date.now() - tsNum) > 60 * 1000) {
    return false;
  }

  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${ts}:${action}:${target}`)
    .digest("hex");

  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expectedBuf.length) return false;

  return crypto.timingSafeEqual(sigBuf, expectedBuf);
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const rawIp = searchParams.get("ip") || "";
    const ip = normalizeIpAddress(rawIp);

    const ts = request.headers.get("x-waf-ts");
    const sig = request.headers.get("x-waf-sig");

    if (!verifyInternalWafSignature(ts, sig, "WAF_CHECK_IP", ip)) {
      return NextResponse.json(
        { blocked: false, error: "Signature internal WAF tidak valid." },
        { status: 403 }
      );
    }

    const result = await checkIpBlocked(ip);
    return NextResponse.json(result, {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (err) {
    console.error("[WAF Check-IP API Error]:", err);
    return NextResponse.json({ blocked: false }, { status: 500 });
  }
}
