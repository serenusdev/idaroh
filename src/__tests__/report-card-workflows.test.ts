import { beforeEach, describe, expect, it, vi } from "vitest";
import { KeyedSerialQueue } from "@/modules/report-cards/save-queue";

const mocks = vi.hoisted(() => ({
  requireRole: vi.fn(),
  createClient: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock("@/lib/auth/guards", () => ({ requireRole: mocks.requireRole }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));
vi.mock("@/lib/inngest/client", () => ({
  canDispatchInngestEvents: vi.fn(() => false),
  inngest: { send: vi.fn() },
  REPORT_CARD_BATCH_EVENT: "report-card.batch",
}));
vi.mock("@/lib/db/reader", () => ({ getReadOnlyDb: vi.fn() }));

import { confirmReportCardImportAction } from "@/modules/report-cards/actions";

const termId = "00000000-0000-4000-8000-000000000010";
const studentId = "00000000-0000-4000-8000-000000000011";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireRole.mockResolvedValue({ id: "operator", roles: ["pengurus"] });
  mocks.rpc.mockResolvedValue({ data: null, error: null });
  mocks.createClient.mockResolvedValue({ rpc: mocks.rpc });
});

describe("report-card workflow safeguards", () => {
  it("rejects duplicate student rows before writing any report cards", async () => {
    const result = await confirmReportCardImportAction(termId, [
      { studentId, diniyahScores: [{ subject: "Fiqih", score: 90 }] },
      { studentId, diniyahScores: [{ subject: "Fiqih", score: 70 }] },
    ]);

    expect(result).toEqual({
      success: false,
      imported: 0,
      errors: [{ studentId, message: "Santri tercantum lebih dari sekali dalam impor." }],
    });
    expect(mocks.createClient).not.toHaveBeenCalled();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("serializes writes for the same report row", async () => {
    const queue = new KeyedSerialQueue();
    const sequence: string[] = [];
    let markFirstStarted!: () => void;
    let releaseFirst!: () => void;
    const firstStarted = new Promise<void>((resolve) => { markFirstStarted = resolve; });
    const firstGate = new Promise<void>((resolve) => { releaseFirst = resolve; });
    const first = queue.run(studentId, async () => {
      sequence.push("first-start");
      markFirstStarted();
      await firstGate;
      sequence.push("first-finish");
    });
    const second = queue.run(studentId, async () => { sequence.push("second"); });

    await firstStarted;
    expect(sequence).toEqual(["first-start"]);
    releaseFirst();
    await Promise.all([first, second]);
    expect(sequence).toEqual(["first-start", "first-finish", "second"]);
  });
});
