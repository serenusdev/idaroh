import { z } from "zod";

const requiredText = (label: string, max = 500) =>
  z.string({ error: `${label} wajib diisi.` }).trim().min(1, `${label} wajib diisi.`).max(max, `${label} terlalu panjang.`);

export const gatePassSchema = z.object({
  studentId: requiredText("Santri"),
  reason: requiredText("Alasan", 1000),
  destination: requiredText("Tujuan", 200),
  dueBackAt: z.string().min(1, "Batas waktu kembali wajib diisi."),
});

export const financeTransactionSchema = z.object({
  category: requiredText("Kategori", 120),
  description: requiredText("Keterangan", 500),
  amount: z.coerce.number({ error: "Nominal harus berupa angka." }).finite("Nominal tidak valid.").positive("Nominal harus lebih besar dari Rp0."),
  transactionDate: z.string().min(1, "Tanggal transaksi wajib diisi."),
  direction: z.enum(["income", "expense"], { error: "Jenis transaksi tidak valid." }),
});

export const pocketTransactionSchema = z.object({
  amount: z.coerce.number({ error: "Jumlah harus berupa angka." }).finite("Jumlah tidak valid.").positive("Jumlah harus lebih besar dari Rp0."),
  note: z.string().trim().max(500, "Catatan terlalu panjang.").optional(),
});

export const healthLogSchema = z.object({
  studentId: requiredText("Santri"),
  symptoms: requiredText("Keluhan", 2000),
  actionTaken: requiredText("Tindakan", 2000),
  recordedAt: z.string().min(1, "Waktu pemeriksaan wajib diisi."),
});

export const violationSchema = z.object({
  studentId: requiredText("Santri"),
  category: requiredText("Kategori", 120),
  description: requiredText("Kronologi", 2000),
  occurredAt: z.string().min(1, "Waktu kejadian wajib diisi."),
});

export const facilityTicketSchema = z.object({
  title: requiredText("Judul", 160),
  description: requiredText("Deskripsi", 2000),
  location: requiredText("Lokasi", 200),
  priority: z.enum(["low", "medium", "high"], { error: "Prioritas tidak valid." }),
});

export const feedbackSchema = z.object({
  message: requiredText("Aspirasi", 4000),
  category: requiredText("Kategori", 120),
});

export const mutabaahSchema = z.object({
  studentId: requiredText("Santri"),
  activityDate: z.string().min(1, "Tanggal kegiatan wajib diisi."),
  status: z.enum(["done", "partial", "missed"], { error: "Status kegiatan tidak valid." }),
  notes: z.string().trim().max(1000, "Catatan terlalu panjang.").optional(),
});

export const attendanceCorrectionSchema = z.object({
  attendanceId: requiredText("Presensi"),
  requestedStatus: z.enum(["present", "late", "excused", "absent"], { error: "Status presensi tidak valid." }),
  reason: requiredText("Alasan koreksi", 1000),
});

export const reportCardSchema = z.object({
  studentId: requiredText("Santri"),
  subjectId: requiredText("Mata pelajaran"),
  score: z.coerce.number({ error: "Nilai harus berupa angka." }).min(0, "Nilai minimal 0.").max(100, "Nilai maksimal 100."),
  notes: z.string().trim().max(2000, "Catatan terlalu panjang.").optional(),
});

export type FinanceTransactionInput = z.infer<typeof financeTransactionSchema>;
