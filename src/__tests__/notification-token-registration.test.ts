import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createAdminClient: vi.fn(),
  createClient: vi.fn(),
  upsert: vi.fn(),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: mocks.createAdminClient }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));
import { registerDeviceToken } from "@/modules/notifications/actions";

describe("FCM device-token registration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.createClient.mockResolvedValue({
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: "user-1" } }, error: null }) },
    });
    mocks.upsert.mockResolvedValue({ error: null });
    mocks.createAdminClient.mockReturnValue({
      from: vi.fn(() => ({ upsert: mocks.upsert })),
    });
  });

  it("stores the authenticated user's token and platform", async () => {
    await registerDeviceToken("device-token", "android");
    expect(mocks.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ user_id: "user-1", token: "device-token", platform: "android" }),
      { onConflict: "user_id,token" },
    );
  });

  it("logs an explicit server error and rejects failed database writes", async () => {
    const dbError = { code: "DB_WRITE_FAILED", message: "write failed" };
    mocks.upsert.mockResolvedValue({ error: dbError });
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(registerDeviceToken("device-token", "android")).rejects.toThrow("Failed to register device token");
    expect(errorLog).toHaveBeenCalledWith("[FCM] Device token registration failed", {
      platform: "android",
      code: "DB_WRITE_FAILED",
      message: "write failed",
    });
    expect(JSON.stringify(errorLog.mock.calls)).not.toContain("device-token");
    errorLog.mockRestore();
  });
});
