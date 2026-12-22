import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { taskInputSchema } from "@/lib/validations/tasks";
import { passwordChangeSchema } from "@/lib/validations/iam";

const read = (path: string) => readFileSync(path, "utf8");

describe("RHF/Zod pilot forms", () => {
  it("wires the task form to the centralized schema and inline errors", () => {
    const page = read("src/app/(app)/tugas/page.tsx");
    expect(page).toContain("resolver: zodResolver(taskInputSchema)");
    expect(page).toContain("taskForm.handleSubmit");
    expect(page).toContain("taskForm.formState.errors.title");
    expect(page).toContain("taskForm.formState.errors.dueDateIso");
    expect(taskInputSchema.safeParse({ title: "", priority: "normal", requiresReview: false }).success).toBe(false);
    expect(taskInputSchema.safeParse({ title: "Tugas", priority: "normal", requiresReview: false, dueDateIso: "2026-02-30" }).success).toBe(false);
  });

  it("wires profile and password forms to IAM schemas with inline errors", () => {
    const page = read("src/app/(app)/settings/profile/page.tsx");
    expect(page).toContain("resolver: zodResolver(profileUpdateSchema)");
    expect(page).toContain("resolver: zodResolver(passwordFormSchema)");
    expect(page).toContain("profileForm.formState.errors.fullName");
    expect(page).toContain("passwordForm.formState.errors.newPassword");
    expect(passwordChangeSchema.safeParse({ currentPassword: "lama", newPassword: "Abc123456", }).success).toBe(false);
    expect(passwordChangeSchema.safeParse({ currentPassword: "lama", newPassword: "Abc1234567" }).success).toBe(true);
  });
});
