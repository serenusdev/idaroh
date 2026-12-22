import { z } from "zod";

const requiredText = (label: string, max: number) =>
  z.string({ error: `${label} wajib diisi.` })
    .refine((value) => value.trim().length > 0, `${label} wajib diisi.`)
    .max(max, `${label} maksimal ${max} karakter.`);

const memberTypeSchema = z.string({ error: "Kategori anggota tidak valid." })
  .max(80, "Kategori anggota tidak valid.")
  .refine((value) => ["santri", "ustadz", "pengurus", "yayasan", "lainnya"].includes(value.trim().toLowerCase()), "Kategori anggota tidak valid.");

const assignableRoleSchema = z.string({ error: "Peran akun tidak valid." })
  .max(100, "Peran akun tidak valid.")
  .refine(
    (value) => /^(santri|koordinator|pengurus|yayasan|wali[_ ]santri)(?:\s*[•-].*)?$/i.test(value.trim()),
    "Peran akun tidak valid.",
  );

const registrationRoleSchema = z.string({ error: "Peran tujuan tidak valid." })
  .max(100, "Peran tujuan maksimal 100 karakter.")
  .refine(
    (value) => /^(santri|koordinator|pengurus|yayasan|wali[_ ]santri)(?:\s*[•-].*)?$/i.test(value.trim()),
    "Peran tujuan tidak valid.",
  );

const passwordSchema = z.string({ error: "Kata sandi wajib diisi." })
  .min(10, "Kata sandi minimal 10 karakter.")
  .max(128, "Kata sandi maksimal 128 karakter.")
  .regex(/[A-Za-z]/, "Kata sandi harus mengandung huruf dan angka.")
  .regex(/[0-9]/, "Kata sandi harus mengandung huruf dan angka.");

export const accountApplicationSchema = z.object({
  fullName: requiredText("Nama lengkap", 100),
  email: z.string({ error: "Email wajib diisi." }).trim().min(1, "Email wajib diisi.").email("Format email tidak valid.").max(254, "Email terlalu panjang."),
  phoneNumber: requiredText("Nomor telepon", 30),
  claimedMemberType: memberTypeSchema,
  privacyConsent: z.literal(true, { error: "Persetujuan kebijakan privasi wajib diberikan sebelum mengajukan akun." }),
  privacyConsentVersion: requiredText("Versi kebijakan privasi", 40),
  teamRequested: requiredText("Tim tujuan", 120),
  notes: z.string().max(500, "Catatan permohonan maksimal 500 karakter.").optional(),
  password: passwordSchema,
  turnstileToken: z.string().max(4096, "Token verifikasi tidak valid.").optional(),
  website: z.string().max(500, "Data permohonan tidak valid.").optional(),
});

export const accountApplicationDecisionSchema = z.object({
  applicantId: requiredText("ID pemohon", 100),
  assignedRole: registrationRoleSchema,
  teamId: z.string().max(100, "ID tim terlalu panjang.").nullable().optional(),
});

export const accountRejectionSchema = z.object({
  applicantId: requiredText("ID pemohon", 100),
  reason: requiredText("Alasan penolakan", 1000),
});

export const manualAccountSchema = z.object({
  fullName: requiredText("Nama lengkap", 100),
  email: z.string({ error: "Email wajib diisi." }).trim().min(1, "Email wajib diisi.").email("Format email tidak valid.").max(254, "Email terlalu panjang."),
  phone: requiredText("Nomor telepon", 30),
  role: assignableRoleSchema,
  memberType: memberTypeSchema.optional(),
  teamName: z.string().max(120, "Nama tim maksimal 120 karakter."),
  temporaryPassword: z.string().max(128, "Kata sandi sementara maksimal 128 karakter.").optional(),
  notes: z.string().max(500, "Catatan maksimal 500 karakter.").optional(),
});

export const userIdSchema = requiredText("ID pengguna", 100);
export const deviceIdSchema = requiredText("ID perangkat", 100);
export const mfaFactorIdSchema = requiredText("Faktor MFA", 200);

export const mfaVerificationSchema = z.object({
  factorId: mfaFactorIdSchema,
  code: z.string({ error: "Kode MFA harus terdiri dari 6 angka." }).trim().regex(/^\d{6}$/, "Kode MFA harus terdiri dari 6 angka."),
});

export const profileUpdateSchema = z.object({
  fullName: requiredText("Nama lengkap", 100),
  phoneNumber: z.string({ error: "Nomor telepon tidak valid." }).max(30, "Nomor telepon maksimal 30 karakter."),
  avatarUrl: z.string().max(500, "URL avatar terlalu panjang.").optional(),
});

const avatarFileSchema = z.custom<File>(
  (value) => typeof File !== "undefined" && value instanceof File,
  { error: "File tidak valid." },
).refine((file) => ["image/jpeg", "image/png", "image/webp"].includes(file.type), {
  message: "Format file tidak didukung. Gunakan JPEG, PNG, atau WebP.",
}).refine((file) => file.size <= 2 * 1024 * 1024, {
  message: "Ukuran file melebihi batas 2MB.",
});

export const avatarUploadSchema = z.object({ file: avatarFileSchema });
export const avatarStoragePathSchema = z.string().max(100, "Path avatar tidak valid.");

export const passwordChangeSchema = z.object({
  currentPassword: z.string({ error: "Kata sandi lama wajib diisi." }).min(1, "Kata sandi lama wajib diisi."),
  newPassword: passwordSchema,
});

export const adminUserUpdateSchema = z.object({
  userId: requiredText("User ID", 100),
  payload: z.object({
    fullName: z.string().refine((value) => value.trim().length >= 2, "Nama lengkap minimal 2 karakter.").max(100, "Nama lengkap maksimal 100 karakter.").optional(),
    phoneNumber: z.string().max(30, "Nomor telepon maksimal 30 karakter.").optional(),
    status: z.enum(["active", "suspended", "deactivated"], { error: "Status akun tidak valid." }).optional(),
    teamName: z.string().max(120, "Nama tim maksimal 120 karakter.").optional(),
    roleKey: assignableRoleSchema.optional(),
    memberType: memberTypeSchema.optional(),
  }),
});

export const adminUserRolesSchema = z.object({
  userId: requiredText("User ID", 100),
  roleKeys: z.array(z.string().max(100, "Daftar peran tidak valid.").refine(
    (value) => /^(super[_ ]admin|santri|koordinator|pengurus|yayasan|wali[_ ]santri)(?:\s*[•-].*)?$/i.test(value.trim()),
    "Daftar peran tidak valid.",
  )).min(1, "Minimal satu peran wajib dipertahankan.").max(6, "Daftar peran tidak valid."),
  memberType: memberTypeSchema.optional(),
});
