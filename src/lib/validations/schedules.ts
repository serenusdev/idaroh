import { z } from "zod";

const text = (label: string, max: number) =>
  z.string({ error: `${label} wajib diisi.` })
    .refine((value) => value.trim().length > 0, `${label} wajib diisi.`)
    .max(max, `${label} maksimal ${max} karakter.`);

const id = (label: string) => text(label, 100);

function isValidLocalDateTime(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return false;
  const [year, month, day, hour, minute] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, hour, minute));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day
    && date.getUTCHours() === hour
    && date.getUTCMinutes() === minute;
}

const localDateTime = (label: string) => z.string({ error: `${label} wajib diisi.` })
  .refine(isValidLocalDateTime, `${label} harus berupa waktu WIB yang valid.`);

const audienceConfigSchema = z.object({
  scope: z.enum(["all", "member_type", "team", "users"], { error: "Sasaran agenda tidak valid." }),
  memberTypes: z.array(z.string().min(1).max(80)).max(100).optional(),
  teamIds: z.array(z.string().min(1).max(100)).max(100).optional(),
  userIds: z.array(z.string().min(1).max(100)).max(500).optional(),
});

export const announcementInputSchema = z.object({
  title: text("Judul pengumuman", 160),
  bodyMarkdown: text("Isi pengumuman", 20000),
  priority: z.enum(["normal", "important"], { error: "Prioritas pengumuman tidak valid." }),
  targetAudienceLabel: text("Sasaran pengumuman", 160),
  audienceConfig: audienceConfigSchema.optional(),
  teamId: z.string().max(100, "ID tim terlalu panjang.").optional(),
  scheduledFor: z.union([localDateTime("Waktu terbit"), z.string().datetime({ offset: true, message: "Waktu terbit tidak valid." })]).nullable().optional(),
  expiresAt: z.union([localDateTime("Waktu kedaluwarsa"), z.string().datetime({ offset: true, message: "Waktu kedaluwarsa tidak valid." })]).nullable().optional(),
  status: z.enum(["draft", "published"], { error: "Status pengumuman tidak valid." }).optional(),
});

export const announcementIdSchema = id("ID pengumuman");
export const announcementDeleteSchema = z.object({
  announcementId: announcementIdSchema,
  reason: z.string().max(1000, "Alasan maksimal 1.000 karakter.").optional(),
});

export const eventInputSchema = z.object({
  title: text("Judul agenda", 160),
  description: z.string().max(10000, "Deskripsi agenda maksimal 10.000 karakter.").optional(),
  startsAt: localDateTime("Waktu mulai"),
  endsAt: localDateTime("Waktu selesai"),
  location: text("Lokasi agenda", 200),
  category: z.enum(["teknologi", "keagamaan", "operasional", "umum"], { error: "Kategori agenda tidak valid." }),
  audienceConfig: audienceConfigSchema.optional(),
  teamId: z.string().max(100, "ID tim terlalu panjang.").optional(),
  recurrenceRule: z.enum(["none", "daily", "weekly"], { error: "Pola agenda berulang tidak valid." }).optional(),
  recurrenceUntil: z.union([localDateTime("Batas pengulangan"), z.string().datetime({ offset: true, message: "Batas pengulangan tidak valid." })]).optional(),
  changeNote: z.string().max(1000, "Catatan perubahan maksimal 1.000 karakter.").optional(),
});

export const eventUpdateSchema = z.object({
  eventId: id("ID agenda"),
  payload: eventInputSchema,
});

export const eventIdSchema = id("ID agenda");

export const eventCancelSchema = z.object({
  eventId: eventIdSchema,
  reason: z.string().max(1000, "Alasan maksimal 1.000 karakter.").optional(),
});

export const eventOccurrenceSchema = z.object({
  eventRef: id("Referensi agenda"),
  cancelled: z.boolean({ error: "Status agenda tidak valid." }),
  reason: z.string().max(300, "Alasan maksimal 300 karakter.").optional(),
});

export const announcementUpdateSchema = z.object({
  announcementId: announcementIdSchema,
  payload: announcementInputSchema.extend({
    scheduledFor: z.union([localDateTime("Waktu terbit"), z.string().datetime({ offset: true, message: "Waktu terbit tidak valid." })]).nullable().optional(),
    expiresAt: z.union([localDateTime("Waktu kedaluwarsa"), z.string().datetime({ offset: true, message: "Waktu kedaluwarsa tidak valid." })]).nullable().optional(),
    status: z.enum(["draft", "published"], { error: "Status pengumuman tidak valid." }).optional(),
  }),
});
