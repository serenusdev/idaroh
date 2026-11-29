import { describe, expect, it } from "vitest";
import { matchStudent, parseCsv } from "@/modules/report-cards/parser";

const students = [
  { id: "student-a", nis: "IDH-2026-0001", full_name: "Ahmad Fulan" },
  { id: "student-b", nis: "IDH-2026-0002", full_name: "Ahmad Fulan" },
  { id: "student-c", nis: "IDH-2026-0003", full_name: "Siti Aminah" },
];

describe("report-card import matching", () => {
  it("matches an exact NIS without relying on a duplicated name", () => {
    const row = parseCsv("nis,full_name\nIDH-2026-0002,Ahmad Fulan")[0];
    expect(matchStudent(row, students)).toMatchObject({ student: { id: "student-b" }, confidence: 1 });
  });

  it("refuses name-only matches when the name is ambiguous", () => {
    const row = parseCsv("full_name\nAhmad Fulan")[0];
    expect(matchStudent(row, students)).toEqual({ student: null, confidence: 0 });
  });

  it("requires manual selection when a supplied NIS does not match, even if the name does", () => {
    const row = parseCsv("nis,full_name\nIDH-9999-9999,Siti Aminah")[0];
    expect(matchStudent(row, students)).toEqual({ student: null, confidence: 0 });
  });
});