import { z } from "zod";

const validFileOrNull = z.custom<File | null>(
  (value) => value === null || (typeof File !== "undefined" && value instanceof File),
  { error: "Bukti pembayaran tidak valid." },
);

const positiveMoney = z.number({ error: "Nominal harus berupa angka." })
  .finite("Nominal tidak valid.")
  .positive("Nominal harus lebih besar dari Rp0.")
  .refine((amount) => Math.round(amount * 100) === amount * 100, "Nominal maksimal dua angka desimal.");

const id = (label: string) => z.string({ error: `${label} tidak valid.` })
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i, `${label} tidak valid.`);

export const pocketTransactionInputSchema = z.object({
  studentId: id("Santri"),
  txType: z.enum(["deposit", "withdrawal", "adjustment"], { error: "Jenis mutasi tidak valid." }),
  amount: positiveMoney,
  note: z.string({ error: "Catatan tidak valid." }).max(500, "Catatan maksimal 500 karakter."),
  proof: validFileOrNull,
});

export const tuitionPaymentInputSchema = z.object({
  studentId: id("Santri"),
  billingMonth: z.string({ error: "Bulan tagihan tidak valid." })
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Bulan tagihan tidak valid."),
  amount: positiveMoney,
  proof: validFileOrNull,
});

export const tuitionDecisionInputSchema = z.object({
  paymentId: id("Pembayaran"),
  decision: z.enum(["verified", "rejected"], { error: "Keputusan pembayaran tidak valid." }),
  rejectionReason: z.string().max(1000, "Alasan penolakan maksimal 1.000 karakter.").optional(),
}).refine(
  (input) => input.decision !== "rejected" || (input.rejectionReason?.trim().length ?? 0) >= 3,
  { message: "Alasan penolakan minimal 3 karakter.", path: ["rejectionReason"] },
);
