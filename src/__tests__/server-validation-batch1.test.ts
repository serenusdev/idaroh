import { describe, expect, it } from "vitest";
import {
  accountApplicationSchema,
  announcementInputSchema,
  eventInputSchema,
  pocketTransactionInputSchema,
  projectInputSchema,
  taskInputSchema,
  tuitionDecisionInputSchema,
  tuitionPaymentInputSchema,
} from "@/lib/validations";

describe("validasi server batch 1", () => {
  it("menolak identitas IAM kosong, tipe salah, dan nilai melebihi batas", () => {
    const valid = {
      fullName: "Ahmad Fauzi",
      email: "ahmad@example.id",
      phoneNumber: "08123456789",
      claimedMemberType: "santri",
      privacyConsent: true,
      privacyConsentVersion: "2026-11-13.1",
      teamRequested: "Sentra Digital",
      password: "aman123456",
    };

    expect(accountApplicationSchema.safeParse({ ...valid, fullName: "   " }).success).toBe(false);
    expect(accountApplicationSchema.safeParse({ ...valid, phoneNumber: 12345 }).success).toBe(false);
    expect(accountApplicationSchema.safeParse({ ...valid, claimedMemberType: "administrator" }).success).toBe(false);
    expect(accountApplicationSchema.safeParse({ ...valid, notes: "x".repeat(501) }).success).toBe(false);
  });

  it("menolak transaksi keuangan dengan nilai negatif, tipe nominal salah, dan enum invalid", () => {
    const validPocket = {
      studentId: "123e4567-e89b-42d3-a456-426614174000",
      txType: "deposit",
      amount: 125000,
      note: "",
      proof: null,
    };
    expect(pocketTransactionInputSchema.safeParse({ ...validPocket, amount: -1 }).success).toBe(false);
    expect(pocketTransactionInputSchema.safeParse({ ...validPocket, amount: "125000" }).success).toBe(false);
    expect(pocketTransactionInputSchema.safeParse({ ...validPocket, txType: "transfer" }).success).toBe(false);
    expect(pocketTransactionInputSchema.safeParse({ ...validPocket, note: "x".repeat(501) }).success).toBe(false);

    const tuition = { studentId: validPocket.studentId, billingMonth: "2026-12", amount: 1000, proof: null };
    expect(tuitionPaymentInputSchema.safeParse({ ...tuition, amount: 0 }).success).toBe(false);
    expect(tuitionPaymentInputSchema.safeParse({ ...tuition, billingMonth: "2026-13" }).success).toBe(false);
    expect(tuitionDecisionInputSchema.safeParse({ paymentId: validPocket.studentId, decision: "rejected", rejectionReason: "x" }).success).toBe(false);
  });

  it("menolak proyek dan tugas kosong, tipe tidak sesuai, enum invalid, dan teks terlalu panjang", () => {
    expect(projectInputSchema.safeParse({ name: "" }).success).toBe(false);
    expect(projectInputSchema.safeParse({ name: "Proyek", status: "running" }).success).toBe(false);

    const validTask = { title: "Piket", priority: "normal", requiresReview: false };
    expect(taskInputSchema.safeParse({ ...validTask, title: " " }).success).toBe(false);
    expect(taskInputSchema.safeParse({ ...validTask, priority: "critical" }).success).toBe(false);
    expect(taskInputSchema.safeParse({ ...validTask, requiresReview: "false" }).success).toBe(false);
    expect(taskInputSchema.safeParse({ ...validTask, description: "x".repeat(5001) }).success).toBe(false);
    expect(taskInputSchema.safeParse({ ...validTask, description: "x".repeat(10001) }).success).toBe(false);
    expect(taskInputSchema.safeParse({ ...validTask, dueDateIso: "2026-02-30" }).success).toBe(false);
  });

  it("menolak jadwal dengan tanggal tidak valid, input kosong, dan enum tidak dikenal", () => {
    const event = {
      title: "Kajian",
      startsAt: "2026-12-20T08:30",
      endsAt: "2026-12-20T09:30",
      location: "Aula",
      category: "keagamaan",
    };
    expect(eventInputSchema.safeParse({ ...event, title: " " }).success).toBe(false);
    expect(eventInputSchema.safeParse({ ...event, startsAt: "2026-02-30T08:30" }).success).toBe(false);
    expect(eventInputSchema.safeParse({ ...event, category: "lainnya" }).success).toBe(false);
    expect(eventInputSchema.safeParse({ ...event, endsAt: 123 }).success).toBe(false);

    expect(announcementInputSchema.safeParse({
      title: "Pengumuman",
      bodyMarkdown: "Isi",
      priority: "urgent",
      targetAudienceLabel: "Semua",
    }).success).toBe(false);
  });
});
