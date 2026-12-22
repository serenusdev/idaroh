import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ instances: [] as Array<{ limit: ReturnType<typeof vi.fn> }> }));

vi.mock("@upstash/redis", () => ({ Redis: class Redis {} }));
vi.mock("@upstash/ratelimit", () => ({
  Ratelimit: class FakeRatelimit {
    static slidingWindow(limit: number, window: string) {
      return { limit, window };
    }
    limit = vi.fn(async () => ({ success: true }));
    constructor() {
      state.instances.push(this);
    }
  },
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));

import { enforceRateLimit } from "@/lib/rate-limit";

describe("Upstash rate-limit cache", () => {
  beforeEach(() => {
    state.instances.length = 0;
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example.test");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "token");
  });

  it("uses separate cached limiters for separate limit/window pairs", async () => {
    await enforceRateLimit("first", 10, 900);
    await enforceRateLimit("second", 20, 60);
    await enforceRateLimit("third", 10, 900);

    expect(state.instances).toHaveLength(2);
    expect(state.instances[0].limit).toHaveBeenCalledWith("first");
    expect(state.instances[1].limit).toHaveBeenCalledWith("second");
    expect(state.instances[0].limit).toHaveBeenCalledWith("third");
  });
});
