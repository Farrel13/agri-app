interface RateLimitRecord {
  count: number;
  resetTime: number;
}

const memoryStore = new Map<string, RateLimitRecord>();

export function getClientIp(headers?: Record<string, string | string[] | undefined>): string {
  if (!headers) return "127.0.0.1";

  const readHeader = (key: string): string => {
    const val = headers[key] ?? headers[key.toLowerCase()];
    if (Array.isArray(val)) return (val[0] || "").trim();
    return typeof val === "string" ? val.trim() : "";
  };

  const trustCloudflareFirst = process.env.TRUST_CLOUDFLARE_IP === "true";
  const platformHeaders = trustCloudflareFirst
    ? ["cf-connecting-ip", "x-real-ip", "x-vercel-forwarded-for"]
    : ["x-real-ip", "cf-connecting-ip", "x-vercel-forwarded-for"];

  for (const headerName of platformHeaders) {
    const ip = readHeader(headerName);
    if (ip) return ip;
  }

  // Hanya gunakan fallback x-forwarded-for (entri paling kanan) di luar production
  if (process.env.NODE_ENV !== "production") {
    const fwd = readHeader("x-forwarded-for");
    if (fwd) {
      const parts = fwd.split(",").map((p) => p.trim()).filter(Boolean);
      if (parts.length > 0) return parts[parts.length - 1];
    }
  }

  return "127.0.0.1";
}

export async function checkRateLimit(
  key: string,
  maxAttempts = 10,
  windowMs = 60 * 1000
): Promise<{ success: boolean; remaining: number }> {
  const now = Date.now();
  const record = memoryStore.get(key);

  if (!record || now > record.resetTime) {
    memoryStore.set(key, { count: 1, resetTime: now + windowMs });
    return { success: true, remaining: maxAttempts - 1 };
  }

  if (record.count >= maxAttempts) {
    return { success: false, remaining: 0 };
  }

  record.count += 1;
  return { success: true, remaining: maxAttempts - record.count };
}

export async function checkServerActionRateLimit(
  actionName: string,
  userId: string,
  maxRequests = 30,
  windowMs = 60 * 1000
): Promise<{ allowed: boolean; message: string }> {
  const res = await checkRateLimit(`sa_${actionName}_${userId}`, maxRequests, windowMs);
  if (!res.success) {
    return {
      allowed: false,
      message: "Terlalu banyak permintaan. Mohon tunggu sebentar lalu coba lagi.",
    };
  }
  return { allowed: true, message: "" };
}
