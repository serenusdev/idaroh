import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { renderReportCardPdf } from "@/modules/report-cards/pdf";

describe("official report-card PDF", () => {
  it("renders the four structured blocks and embeds a graphical verification QR", async () => {
    const pdfBytes = await renderReportCardPdf({
      id: "report-card-1",
      studentId: "student-1",
      nis: "IDH-2026-0012",
      fullName: "Fájar Ahmad",
      termCode: "2026-GANJIL",
      termName: "Semester Ganjil 2026",
      dormRoom: "Kamar 3",
      halaqahGroup: "Halaqah A",
      verificationHash: "verify-hash",
      tahfidzData: { target_juz: 4, achieved_juz: 3, tajwid_grade: "Jayyid", halaqah_logs: [] },
      diniyahScores: [{ subject: "Fiqih", score: 88, grade: "Jayyid Jiddan" }],
      adabScores: { Kemandirian: "Baik", musyrif_note: "Terus menjaga disiplin." },
      attendanceSummary: { present: 90, late: 2, excused: 3, tasks_completed: 8, reports_submitted: 9, source: "auto_idaroh" },
    }, "https://id.aroh.example");
    const pdf = await PDFDocument.load(pdfBytes);
    expect(pdf.getPageCount()).toBeGreaterThan(0);
    expect(Buffer.from(pdfBytes).toString("latin1")).toContain("/Subtype /Image");
    expect(readFileSync("src/modules/report-cards/pdf.ts", "utf8")).not.toContain("JSON.stringify");
  });

  it("paginates long subject and halaqah data instead of overflowing one page", async () => {
    const pdfBytes = await renderReportCardPdf({
      id: "report-card-2",
      studentId: "student-2",
      nis: "IDH-2026-0013",
      fullName: "Santri Uji",
      dormRoom: null,
      halaqahGroup: null,
      verificationHash: "verify-hash-2",
      tahfidzData: { halaqah_logs: Array.from({ length: 10 }, (_, index) => ({ entry_type: "ziyadah", surah_name: `Surat ${index}`, ayah_from: 1, ayah_to: 30, quality_grade: "Jayyid" })) },
      diniyahScores: Array.from({ length: 45 }, (_, index) => ({ subject: `Kitab ${index}`, score: index + 50 })),
      adabScores: {},
      attendanceSummary: {},
    }, "https://id.aroh.example");
    const pdf = await PDFDocument.load(pdfBytes);
    expect(pdf.getPageCount()).toBeGreaterThan(1);
  });
});