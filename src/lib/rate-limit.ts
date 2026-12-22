import { createAdminClient } from "@/lib/supabase/admin";
import { Redis } from "@upstash/redis";
import { Ratelimit } from "@upstash/ratelimit";

const upstashLimiters = new Map<string, Ratelimit>();

function getUpstashLimiter(limit: number, windowSeconds: number) {
  const cacheKey = `${limit}:${windowSeconds}`;
  const cached = upstashLimiters.get(cacheKey);
  if (cached) return cached;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    return null;
  }
  const limiter = new Ratelimit({
    redis: new Redis({ url, token }),
    limiter: Ratelimit.slidingWindow(limit, `${windowSeconds} s`),
    prefix: "idaroh:rate-limit",
  });
  upstashLimiters.set(cacheKey, limiter);
  return limiter;
}

export async function enforceRateLimit(
  key: string,
  limit: number,
  windowSeconds: number
): Promise<boolean> {
  const limiter = getUpstashLimiter(limit, windowSeconds);
  if (limiter) {
    const result = await limiter.limit(key.slice(0, 180));
    return result.success;
  }
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("check_rate_limit", {
    p_key: key.slice(0, 180),
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });
  if (error) throw error;
  return data === true;
}
