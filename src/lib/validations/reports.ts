import { z } from "zod";

export const reportItemFormSchema = z.object({
  categoryId: z.string().max(100, "Kategori aktivitas tidak valid."),
  title: z.string().trim().max(500, "Judul aktivitas terlalu panjang."),
  description: z.string().trim().max(10000, "Deskripsi kegiatan terlalu panjang."),
  resultProgress: z.string().trim().max(10000, "Hasil dan progres terlalu panjang."),
  obstacles: z.string().trim().max(10000, "Kendala terlalu panjang."),
  durationMinutes: z.number({ error: "Durasi harus berupa angka." })
    .int("Durasi harus berupa bilangan bulat.")
    .min(15, "Durasi minimal 15 menit."),
});

export const dailyReportFormSchema = z.object({
  reportDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal laporan tidak valid."),
  items: z.array(reportItemFormSchema).min(1, "Laporan harus memiliki minimal 1 aktivitas."),
});

export const dailyReportSubmitFormSchema = dailyReportFormSchema.extend({
  items: z.array(reportItemFormSchema.extend({
    title: z.string().trim().min(1, "Judul aktivitas wajib diisi.").max(500, "Judul aktivitas terlalu panjang."),
    description: z.string().trim().min(1, "Deskripsi kegiatan wajib diisi.").max(10000, "Deskripsi kegiatan terlalu panjang."),
  })).min(1, "Laporan wajib memiliki minimal 1 aktivitas."),
});

const reportActionItemSchema = z.object({
  id: z.string().trim().min(1, "ID aktivitas wajib diisi.").max(100, "ID aktivitas tidak valid."),
  categoryId: z.string().trim().max(100, "Kategori aktivitas tidak valid."),
  title: z.string().trim().max(500, "Judul aktivitas terlalu panjang."),
  description: z.string().trim().max(10000, "Deskripsi kegiatan terlalu panjang."),
  resultProgress: z.string().trim().max(10000, "Hasil dan progres terlalu panjang.").optional(),
  obstacles: z.string().trim().max(10000, "Kendala terlalu panjang.").optional(),
  durationMinutes: z.number({ error: "Durasi harus berupa angka." }).int("Durasi harus berupa bilangan bulat.").positive("Durasi harus lebih dari 0."),
  sortOrder: z.number({ error: "Urutan aktivitas tidak valid." }).int("Urutan aktivitas tidak valid.").min(1, "Urutan aktivitas tidak valid."),
});

export const dailyReportActionPayloadSchema = z.object({
  reportId: z.string().trim().min(1, "ID laporan wajib diisi.").max(100, "ID laporan tidak valid."),
  reportDate: dailyReportFormSchema.shape.reportDate,
  items: z.array(reportActionItemSchema).min(1, "Laporan harus memiliki minimal 1 aktivitas."),
});

export const dailyReportSubmitActionPayloadSchema = dailyReportActionPayloadSchema.extend({
  items: z.array(reportActionItemSchema.extend({
    title: z.string().trim().min(1, "Judul aktivitas wajib diisi.").max(500, "Judul aktivitas terlalu panjang."),
    description: z.string().trim().min(1, "Deskripsi kegiatan wajib diisi.").max(10000, "Deskripsi kegiatan terlalu panjang."),
  })).min(1, "Laporan wajib memiliki minimal 1 aktivitas."),
});

export type DailyReportFormValues = z.infer<typeof dailyReportFormSchema>;
