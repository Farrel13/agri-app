import { Redis } from "@upstash/redis";

const redisUrl =
  process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const redisToken =
  process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;

/**
 * Shared Upstash Redis client (compatible with both Edge Middleware and Node.js runtime).
 * Returns null when Redis environment variables are not configured.
 */
export const upstashRedis: Redis | null =
  redisUrl && redisToken
    ? new Redis({ url: redisUrl, token: redisToken })
    : null;
