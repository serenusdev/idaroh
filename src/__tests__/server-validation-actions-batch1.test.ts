import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createAdminClient: vi.fn(),
  createClient: vi.fn(),
  requireAuthUser: vi.fn(),
  requireRole: vi.fn(),
}));

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: mocks.createAdminClient }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));
vi.mock("@/lib/auth/guards", () => ({
  requireAuthUser: mocks.requireAuthUser,
  requireRole: mocks.requireRole,
}));

import { adminUpdateUserAction } from "@/modules/iam/actions";
import { recordPocketTransactionAction } from "@/modules/finance/actions";
import { createTaskAction } from "@/modules/tasks/actions";
import { createEventAction } from "@/modules/schedules/actions";

describe("validasi aksi server sebelum akses database", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireAuthUser.mockResolvedValue({ id: "operator-1", roles: ["pengurus"], role: "pengurus" });
    mocks.requireRole.mockResolvedValue({ id: "operator-1", full_name: "Operator" });
  });

  it("mengembalikan validasi ramah dan tidak membuat client database untuk payload invalid", async () => {
    const iam = await adminUpdateUserAction("user-1", { roleKey: "super_admin" });
    const finance = await recordPocketTransactionAction({
      studentId: "not-a-uuid",
      txType: "unknown" as never,
      amount: -10,
      note: "",
      proof: null,
    });
    const tasks = await createTaskAction({
      title: " ",
      priority: "normal",
      requiresReview: false,
    });
    const schedules = await createEventAction({
      title: "Kajian",
      startsAt: "2026-12-20T08:30",
      endsAt: "2026-12-20T09:30",
      location: "Aula",
      category: "invalid" as never,
    });

    expect(iam.success).toBe(false);
    expect(finance.ok).toBe(false);
    expect(tasks.success).toBe(false);
    expect(schedules.success).toBe(false);
    const financeMessage = finance.ok ? "" : finance.message;
    expect([iam.message, financeMessage, tasks.message, schedules.message].every((message) => message.length > 0)).toBe(true);
    expect(mocks.createAdminClient).not.toHaveBeenCalled();
    expect(mocks.createClient).not.toHaveBeenCalled();
  });
});
