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
  temperatureC: z.coerce.number({ error: "Suhu harus berupa angka." }).min(30, "Suhu minimal 30°C.").max(45, "Suhu maksimal 45°C.").nullable().optional(),
  absenceDays: z.coerce.number({ error: "Jumlah hari harus berupa angka." }).int("Jumlah hari harus bilangan bulat.").min(0, "Jumlah hari tidak boleh negatif.").max(30, "Jumlah hari maksimal 30."),
  severity: z.enum(["routine", "urgent", "emergency"], { error: "Tingkat urgensi tidak valid." }),
  actionTaken: z.string().trim().max(2000, "Tindakan terlalu panjang.").optional(),
  recordedAt: z.string().optional(),
});

export const violationSchema = z.object({
  studentId: requiredText("Santri"),
  category: requiredText("Jenis pelanggaran", 120),
  description: requiredText("Kronologi", 2000),
  severity: z.enum(["ringan", "sedang", "berat"], { error: "Tingkat pelanggaran tidak valid." }),
  occurredAt: z.string().optional(),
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

export const facilityAssetSchema = z.object({
  name: requiredText("Nama aset", 160),
  category: requiredText("Kategori", 120),
  location: requiredText("Lokasi", 200),
  quantity: z.coerce.number({ error: "Jumlah harus berupa angka." }).int("Jumlah harus bilangan bulat.").min(0, "Jumlah tidak boleh negatif."),
});

export const feedbackModerationSchema = z.object({
  moderationNote: z.string().trim().max(1000, "Catatan moderasi maksimal 1.000 karakter."),
  responseText: z.string().trim().max(3000, "Tanggapan maksimal 3.000 karakter."),
});

export type FinanceTransactionInput = z.infer<typeof financeTransactionSchema>;
