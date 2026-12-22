import { z } from "zod";

const text = (label: string, max: number) =>
  z.string({ error: `${label} harus berupa teks.` }).trim().min(1, `${label} wajib diisi.`).max(max, `${label} terlalu panjang.`);
const id = (label: string, max = 100) => text(label, max);
const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal harus berformat YYYY-MM-DD.");
const timeOnly = z.string().trim().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Jam harus berformat HH:MM.");

export const resourceIdSchema = id("ID resource");
export const resourceAdminInputSchema = z.object({
  legacyRecordId: z.string().trim().max(100, "ID legacy terlalu panjang.").nullable().optional(),
  name: text("Nama resource", 200),
  slug: text("Slug resource", 200),
  description: text("Deskripsi", 5000),
  categoryId: z.string().trim().max(100, "ID kategori terlalu panjang.").nullable().optional(),
  officialUrl: z.string().trim().url("URL resmi tidak valid.").max(2000, "URL resmi terlalu panjang.").nullable().optional(),
  visibility: z.enum(["internal", "restricted"], { error: "Visibilitas resource tidak valid." }),
  status: z.enum(["draft", "published", "archived"], { error: "Status resource tidak valid." }),
  tags: z.array(text("Tag", 80)).max(20, "Maksimal 20 tag.") ,
  accessSetup: z.string().trim().max(5000, "Panduan akses terlalu panjang.").nullable().optional(),
  howToUse: z.string().trim().max(5000, "Cara penggunaan terlalu panjang.").nullable().optional(),
  workflowExamples: z.string().trim().max(5000, "Contoh alur terlalu panjang.").nullable().optional(),
  limitationsCautions: z.string().trim().max(5000, "Batasan terlalu panjang.").nullable().optional(),
  officialSources: z.string().trim().max(5000, "Sumber resmi terlalu panjang.").nullable().optional(),
  documentationStatus: z.string().trim().max(5000, "Status dokumentasi terlalu panjang.").nullable().optional(),
});
export const resourceArchiveSchema = z.object({ resourceId: resourceIdSchema, archived: z.boolean({ error: "Status arsip harus berupa boolean." }) });
export const resourceVisibilityRulesSchema = z.object({
  resourceId: resourceIdSchema,
  roleKeys: z.array(text("Peran", 40)).max(20, "Terlalu banyak peran."),
  teamIds: z.array(id("ID tim")).max(100, "Terlalu banyak tim."),
});
export const resourceRevisionSchema = z.object({ resourceId: resourceIdSchema, revisionId: id("ID revisi") });
export const resourceImportSchema = z.object({
  fileName: text("Nama file", 255),
  csv: z.string({ error: "Isi CSV harus berupa teks." }).max(5_000_000, "Isi CSV terlalu besar."),
});

export const teamCoordinatorSchema = z.object({ teamId: id("ID tim"), userId: id("ID anggota"), userName: text("Nama anggota", 200) });
export const teamMemberSchema = z.object({
  teamId: id("ID tim"),
  userId: id("ID anggota"),
  teamRole: z.enum(["member", "coordinator", "assistant"], { error: "Peran tim tidak valid." }).optional(),
  title: z.string().trim().max(200, "Jabatan terlalu panjang.").optional(),
});
export const peopleReviewerAssignmentSchema = z.object({
  revieweeId: id("ID yang ditinjau"),
  reviewerId: id("ID reviewer"),
  kind: z.enum(["report", "attendance_correction", "task"], { error: "Jenis reviewer tidak valid." }).optional(),
  reason: z.string().trim().max(1000, "Alasan terlalu panjang.").optional(),
});
export const personalBioSchema = z.object({ userId: id("ID pengguna"), bio: z.string({ error: "Bio harus berupa teks." }).trim().max(500, "Bio maksimal 500 karakter.") });

export const memberImportSchema = z.object({
  fileName: text("Nama file", 255),
  csv: z.string({ error: "Isi CSV harus berupa teks." }).max(5_000_000, "Isi CSV terlalu besar."),
});
export const operationalAnalyticsQuerySchema = z.object({
  from: dateOnly.optional(),
  to: dateOnly.optional(),
  teamId: z.string().trim().max(100, "ID tim terlalu panjang.").optional(),
});
export const analyticsDrilldownSchema = z.object({
  metric: z.enum(["attendance", "reports", "tasks"], { error: "Metrik analitik tidak valid." }),
  from: dateOnly.optional(),
  to: dateOnly.optional(),
});
export const taskCommentSchema = z.object({
  taskId: id("ID tugas"),
  body: text("Komentar", 5000),
  mentionedUserIds: z.array(id("ID pengguna")).max(50, "Terlalu banyak mention."),
});
export const taskAttachmentIdSchema = id("ID lampiran");
export const backupRunTypeSchema = z.enum(["database", "storage", "restore_test"], { error: "Jenis backup tidak valid." });

export const auditedExportSchema = z.object({
  exportType: z.enum(["csv", "pdf"], { error: "Format ekspor tidak valid." }),
  category: text("Kategori ekspor", 80),
  requesterName: z.string().trim().max(200, "Nama pemohon terlalu panjang.").optional(),
  filters: z.object({ dateFrom: dateOnly.nullable().optional(), dateTo: dateOnly.nullable().optional() }).optional(),
});
export const complianceQuerySchema = z.object({
  query: z.string({ error: "Pencarian harus berupa teks." }).max(200, "Pencarian terlalu panjang."),
  scope: z.string().trim().min(1, "Scope wajib diisi.").max(80, "Scope terlalu panjang."),
  page: z.number({ error: "Halaman harus berupa angka." }).int("Halaman harus bilangan bulat.").min(1, "Halaman minimal 1."),
});
export const policySettingsSchema = z.object({
  name: text("Nama kebijakan", 200),
  attendanceCutoffTime: timeOnly,
  attendanceGraceCutoffTime: timeOnly,
  reportDeadlineTime: timeOnly,
  effectiveFrom: dateOnly.optional(),
  changeReason: z.string().trim().max(1000, "Alasan perubahan terlalu panjang.").optional(),
});
export const policyDecisionSchema = z.object({ policyId: id("ID kebijakan"), note: z.string().trim().max(1000, "Catatan terlalu panjang.").optional() });
export const policyIdSchema = id("ID kebijakan");

export const notificationPreferenceSchema = z.boolean({ error: "Pilihan pengingat harus berupa boolean." });
export const notificationIdSchema = id("ID notifikasi");
export const deviceTokenSchema = z.string({ error: "Token perangkat harus berupa teks." }).trim().min(1, "Token perangkat wajib diisi.").max(4096, "Token perangkat terlalu panjang.");
export const devicePlatformSchema = z.enum(["android", "ios", "web"], { error: "Platform perangkat tidak valid." });
export const cronScheduleSchema = z.object({
  jobKey: z.enum(["attendance_reminder", "report_reminder", "backup_manifest"], { error: "Job terjadwal tidak dikenal." }),
  timeWib: timeOnly,
  daysOfWeek: z.array(z.number({ error: "Hari harus berupa angka." }).int("Hari harus bilangan bulat.").min(0, "Hari tidak valid.").max(6, "Hari tidak valid.")).min(1, "Pilih minimal satu hari yang valid (Minggu–Sabtu).").max(7, "Hari tidak valid."),
  enabled: z.boolean({ error: "Status aktif harus berupa boolean." }),
});
