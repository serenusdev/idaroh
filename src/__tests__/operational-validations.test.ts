import { describe, expect, it } from "vitest";
import { attendanceCorrectionSchema, financeTransactionSchema, reportCardSchema } from "@/lib/validations";

describe("validasi operasional terpusat", () => {
  it("menolak nominal keuangan nol atau negatif", () => {
    expect(financeTransactionSchema.safeParse({ category: "Operasional", description: "Pembelian", amount: 0, transactionDate: "2026-12-17", direction: "expense" }).success).toBe(false);
    expect(financeTransactionSchema.safeParse({ category: "Operasional", description: "Pembelian", amount: -100, transactionDate: "2026-12-17", direction: "expense" }).success).toBe(false);
  });

  it("menerima transaksi dan mengubah nominal form menjadi number", () => {
    const result = financeTransactionSchema.safeParse({ category: "SPP", description: "Pembayaran", amount: "125000", transactionDate: "2026-12-17", direction: "income" });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.amount).toBe(125000);
  });

  it("membatasi nilai rapor pada rentang 0 sampai 100", () => {
    expect(reportCardSchema.safeParse({ studentId: "s-1", subjectId: "m-1", score: 101 }).success).toBe(false);
    expect(reportCardSchema.safeParse({ studentId: "s-1", subjectId: "m-1", score: 87 }).success).toBe(true);
  });

  it("menghasilkan pesan Bahasa Indonesia untuk koreksi yang kosong", () => {
    const result = attendanceCorrectionSchema.safeParse({ attendanceId: "a-1", requestedStatus: "present", reason: "" });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0]?.message).toContain("Alasan koreksi wajib diisi");
  });
});
