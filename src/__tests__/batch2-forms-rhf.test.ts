import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { peopleReviewerAssignmentSchema, teamMemberSchema } from "@/lib/validations";

const root = process.cwd();
const laporanPage = readFileSync(resolve(root, "src/app/(app)/laporan/page.tsx"), "utf8");
const peoplePage = readFileSync(resolve(root, "src/app/(app)/admin/people/page.tsx"), "utf8");

describe("Batch 2 RHF form wiring", () => {
  it("connects laporan to a Zod resolver and preserves draft/submit actions", () => {
    expect(laporanPage).toContain("useForm<DailyReportFormValues>");
    expect(laporanPage).toContain("resolver: zodResolver(dailyReportFormSchema)");
    expect(laporanPage).toContain("reportForm.handleSubmit(handleSubmitReport)");
    expect(laporanPage).toContain("saveReportDraftAction");
    expect(laporanPage).toContain("submitReportAction");
    expect(laporanPage).toContain("invalidateReports(queryClient, user)");
    expect(laporanPage).toContain("invalidateReviewQueue(queryClient, user)");
    expect(laporanPage).toContain("formState.errors.items?.[index]?.title?.message");
    expect(laporanPage).toContain("formState.errors.items?.[index]?.description?.message");
  });

  it("rejects invalid laporan values before submit", () => {
    expect(laporanPage).toContain("dailyReportSubmitFormSchema.safeParse(values)");
    expect(laporanPage).toContain("setError(`items.${index}.${field}`");
    expect(laporanPage).toContain("@/lib/validations/reports");
  });

  it("connects people forms to the centralized people schemas with inline errors", () => {
    expect(peoplePage).toContain("resolver: zodResolver(teamMemberSchema)");
    expect(peoplePage).toContain("resolver: zodResolver(peopleReviewerAssignmentSchema)");
    expect(peoplePage).toContain("memberForm.handleSubmit(submitMember)");
    expect(peoplePage).toContain("reviewerForm.handleSubmit(submitReviewer)");
    expect(peoplePage).toContain("memberForm.formState.errors.teamId.message");
    expect(peoplePage).toContain("reviewerForm.formState.errors.reviewerId.message");
  });

  it("keeps invalid people payloads out of the action wiring", () => {
    expect(teamMemberSchema.safeParse({ teamId: "", userId: "user-1", teamRole: "member" }).success).toBe(false);
    expect(teamMemberSchema.safeParse({ teamId: "team-1", userId: "user-1", teamRole: "invalid" }).success).toBe(false);
    expect(peopleReviewerAssignmentSchema.safeParse({ revieweeId: "user-1", reviewerId: "" }).success).toBe(false);
    expect(peopleReviewerAssignmentSchema.safeParse({ revieweeId: "user-1", reviewerId: "user-2", kind: "invalid" }).success).toBe(false);
  });
});
