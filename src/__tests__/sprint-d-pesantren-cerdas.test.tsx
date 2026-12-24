// @vitest-environment jsdom

import * as React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { DarkModeToggle } from "@/components/ui/dark-mode-toggle";
import { ConsistencyHeatmap } from "@/components/dashboard/consistency-heatmap";
import { PrayerAdjustmentIndicator } from "@/components/prayer/prayer-adjustment-indicator";
import { MurojaahFocusWidget } from "@/components/dashboard/murojaah-focus-widget";
import { triggerHaptic } from "@/lib/native/haptics";

describe("Sprint D pesantren cerdas", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = "";
  });

  it("cycles and persists light, dark, and khidmat themes safely", async () => {
    const user = userEvent.setup();
    render(<DarkModeToggle />);
    const toggle = screen.getByRole("button");
    await user.click(toggle);
    expect(localStorage.getItem("theme")).toBe("dark");
    await user.click(toggle);
    expect(localStorage.getItem("theme")).toBe("khidmat");
    expect(document.documentElement.classList.contains("khidmat")).toBe(true);
    await user.click(toggle);
    expect(localStorage.getItem("theme")).toBe("light");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("renders an empty and populated CSS grid heatmap", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<ConsistencyHeatmap cells={[]} />);
    expect(screen.getByRole("status").textContent).toContain("Belum ada aktivitas");
    rerender(<ConsistencyHeatmap cells={[{ date: "Senin, 22 Des", value: 3, detail: "Presensi dan murojaah" }]} />);
    await user.click(screen.getByRole("gridcell"));
    expect(screen.getByRole("status").textContent).toContain("Presensi dan murojaah");
  });

  it("shows Kemenag offset and Sunnah Day labels without network work", () => {
    render(<PrayerAdjustmentIndicator source="myquran_kemenag" offsetMinutes={2} sunnahBadge="Puasa Kamis" />);
    expect(screen.getByText("Jadwal cached")).toBeTruthy();
    expect(screen.getByText("Penyesuaian Kemenag +2 menit")).toBeTruthy();
    expect(screen.getByText("Puasa Kamis")).toBeTruthy();
  });

  it("keeps haptics a safe no-op in web/test", async () => {
    await expect(triggerHaptic("success")).resolves.toBe(false);
  });

  it("updates and resets the local Murojaah focus progress", async () => {
    const user = userEvent.setup();
    render(<MurojaahFocusWidget userId="u-d" />);
    expect(screen.getByText("0%")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "+10%" }));
    expect(screen.getByText("10%")).toBeTruthy();
    expect(localStorage.getItem("idaroh:murojaah-focus:v1:u-d")).toBe("10");
    await user.click(screen.getByRole("button", { name: "Reset" }));
    expect(screen.getByText("0%")).toBeTruthy();
  });
});
