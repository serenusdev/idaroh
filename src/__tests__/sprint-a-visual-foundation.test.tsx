// @vitest-environment jsdom

import * as fs from "node:fs";
import * as React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ExceptionStrip } from "@/components/dashboard/exception-strip";
import { SimulationPill } from "@/components/dashboard/simulation-pill";
import { AnalyticsChart } from "@/components/ui/analytics-chart";
import { KpiNumber } from "@/components/ui/kpi-number";

describe("Sprint A visual foundation", () => {
  it("renders the KPI number without crashing", () => {
    render(<KpiNumber value={42} />);
    expect(screen.getByText("42")).toBeTruthy();
  });

  it("shows a calm state when there are no exceptions", () => {
    render(<ExceptionStrip pendingReports={0} lateAttendance={0} />);
    expect(screen.getByRole("status").textContent).toContain("tidak ada anomali aktif");
  });

  it("shows exception badges with their expected links", () => {
    render(<ExceptionStrip pendingReports={2} lateAttendance={3} nearDeadlineTasks={1} />);
    expect(screen.getByRole("link", { name: /2 laporan pending/i }).getAttribute("href")).toBe("/review");
    expect(screen.getByRole("link", { name: /3 presensi terlambat/i }).getAttribute("href")).toBe("/kehadiran");
    expect(screen.getByRole("link", { name: /1 tugas mendekati tenggat/i }).getAttribute("href")).toBe("/tugas");
  });

  it("shows an informative empty chart state and exposes the range toggle", async () => {
    const user = userEvent.setup();
    render(<AnalyticsChart title="Ringkasan operasional" data={[{ label: "Hari ini", value: 0 }]} dataKey="value" />);
    expect(screen.getByText("Belum ada aktivitas tercatat pada rentang ini")).toBeTruthy();
    expect(screen.getByRole("group", { name: "Rentang waktu grafik" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "7H" }));
    expect(screen.getByRole("button", { name: "7H" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("lets an admin leave the student simulation mode", async () => {
    const user = userEvent.setup();
    const onExit = vi.fn();
    render(<SimulationPill onExit={onExit} />);
    expect(screen.getByText("Simulasi Mode Santri")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Kembali ke Admin" }));
    expect(onExit).toHaveBeenCalledOnce();
  });

  it("keeps AppShell as a client boundary", () => {
    const source = fs.readFileSync("src/components/layout/app-shell.tsx", "utf8");
    expect(source.startsWith('"use client";')).toBe(true);
  });
});
