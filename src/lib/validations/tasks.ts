import { z } from "zod";

const text = (label: string, max: number) =>
  z.string({ error: `${label} wajib diisi.` })
    .refine((value) => value.trim().length > 0, `${label} wajib diisi.`)
    .max(max, `${label} maksimal ${max} karakter.`);

const id = (label: string) => text(label, 100);
const taskStatus = z.enum(["todo", "in_progress", "in_review", "done", "cancelled"], { error: "Status tugas tidak valid." });
const taskPriority = z.enum(["low", "normal", "high", "urgent"], { error: "Prioritas tugas tidak valid." });
const taskVisibility = z.enum(["private", "team", "organization"], { error: "Visibilitas tugas tidak valid." });

export const projectInputSchema = z.object({
  name: text("Nama proyek", 120),
  description: z.string().max(5000, "Deskripsi proyek maksimal 5.000 karakter.").optional(),
  teamName: z.string().max(120, "Nama tim maksimal 120 karakter.").optional(),
  status: z.enum(["planned", "active", "on_hold", "completed", "archived"], { error: "Status proyek tidak valid." }).optional(),
});

export const projectIdSchema = id("ID proyek");

export const taskIdSchema = id("ID tugas");
export const taskStatusUpdateSchema = z.object({
  taskId: taskIdSchema,
  newStatus: taskStatus,
  requiresReview: z.boolean({ error: "Pengaturan review tugas tidak valid." }),
  currentStatus: taskStatus,
  note: z.string().max(1000, "Catatan maksimal 1.000 karakter.").optional(),
});

export const checklistToggleSchema = z.object({
  taskId: taskIdSchema,
  checklistId: id("ID checklist"),
  done: z.boolean({ error: "Status checklist tidak valid." }),
});

export const checklistCreateSchema = z.object({
  taskId: taskIdSchema,
  text: text("Teks checklist", 500),
});

export const checklistUpdateSchema = z.object({
  taskId: taskIdSchema,
  checklistId: id("ID checklist"),
  text: text("Teks checklist", 500),
});

export const checklistDeleteSchema = z.object({
  taskId: taskIdSchema,
  checklistId: id("ID checklist"),
});

export const taskInputSchema = z.object({
  title: text("Judul tugas", 200),
  projectId: z.string().max(100, "ID proyek terlalu panjang.").optional(),
  projectName: z.string().max(120, "Nama proyek maksimal 120 karakter.").optional(),
  priority: taskPriority,
  requiresReview: z.boolean({ error: "Pengaturan review tugas tidak valid." }),
  dueDateStr: z.string().max(100, "Tenggat tugas terlalu panjang.").optional(),
  dueDateIso: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tenggat tugas tidak valid.")
    .refine((value) => {
      const [year, month, day] = value.split("-").map(Number);
      const date = new Date(Date.UTC(year, month - 1, day));
      return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
    }, "Format tenggat tugas tidak valid.")
    .optional(),
  description: z.string().max(5000, "Deskripsi tugas maksimal 5.000 karakter.").optional(),
  assigneeIds: z.array(id("ID penanggung jawab")).max(100, "Maksimal 100 penanggung jawab.").optional(),
  visibility: taskVisibility.optional(),
});

export const taskUpdateSchema = z.object({
  taskId: taskIdSchema,
  payload: taskInputSchema,
});

export const reviewerAssignmentSchema = z.object({
  taskId: taskIdSchema,
  reviewerId: id("ID reviewer"),
});

export const taskReviewSchema = z.object({
  taskId: taskIdSchema,
  decision: z.enum(["approved", "rejected", "comment"], { error: "Keputusan review tidak valid." }),
  note: text("Catatan review", 2000),
});
