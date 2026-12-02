interface RateLimitRecord {
  count: number;
  resetTime: number;
}

const memoryStore = new Map<string, RateLimitRecord>();

export function getClientIp(headers?: Record<string, string | string[] | undefined>): string {
  if (!headers) return "127.0.0.1";
  const fwd = headers["x-forwarded-for"];
  if (typeof fwd === "string" && fwd.trim()) {
    return fwd.split(",")[0].trim();
  }
  const realIp = headers["x-real-ip"];
  if (typeof realIp === "string" && realIp.trim()) {
    return realIp.trim();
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
