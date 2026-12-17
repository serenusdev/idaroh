import { createAdminClient } from "@/lib/supabase/admin";
import { Redis } from "@upstash/redis";
import { Ratelimit } from "@upstash/ratelimit";

let upstashLimiter: Ratelimit | null | undefined;

function getUpstashLimiter(limit: number, windowSeconds: number) {
  if (upstashLimiter !== undefined) return upstashLimiter;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    upstashLimiter = null;
    return upstashLimiter;
  }
  upstashLimiter = new Ratelimit({
    redis: new Redis({ url, token }),
    limiter: Ratelimit.slidingWindow(limit, `${windowSeconds} s`),
    prefix: "idaroh:rate-limit",
  });
  return upstashLimiter;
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
