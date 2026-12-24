// @vitest-environment jsdom

import * as fs from "node:fs";
import * as React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Modal } from "@/components/ui/modal";
import { MorningBriefModal } from "@/components/dashboard/morning-brief-modal";
import { AttendanceHistorySummary } from "@/components/attendance/attendance-history-summary";
import type { PrayerSchedule } from "@/lib/prayer/types";
import type { AttendanceRecordItem } from "@/modules/attendance/types";

const schedule: PrayerSchedule = { dateWib: "2026-12-22", cityLabel: "Cirebon", source: "adhan_fallback", fajr: "04:30", sunrise: "05:50", dhuhr: "11:50", asr: "15:10", maghrib: "18:05", isha: "19:20" };
const todayWib = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
const record: AttendanceRecordItem = { id: "att-1", dateStr: todayWib, dateFormatted: "Hari ini", timeStr: "07:05 WIB", classification: "on_time", label: "Tepat waktu", sessionTitle: "Operasional Santri Pagi", canCorrect: false };

describe("Sprint E modal, contrast, and attendance history", () => {
  it("centers Morning Brief in a 100dvh portal and closes by Escape/action", async () => {
    const user = userEvent.setup();
    localStorage.clear();
    render(<MorningBriefModal userId="u-e" userName="Amin" prayerSchedule={schedule} checkedIn={false} />);
    const dialog = await screen.findByRole("dialog", { name: "Morning brief" });
    expect(dialog.parentElement?.className).toContain("min-h-[100dvh]");
    expect(dialog.parentElement?.className).toContain("backdrop-blur-[2px]");
    await user.click(screen.getByRole("button", { name: "Mulai Hari Ini" }));
    expect(screen.queryByRole("dialog", { name: "Morning brief" })).toBeNull();
    const onClose = vi.fn();
    render(<Modal isOpen onClose={onClose} title="Esc test"><p>Isi</p></Modal>);
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("uses one adaptive scrim and does not hide selected text", () => {
    render(<Modal isOpen onClose={() => {}} title="Satu modal"><p>Isi modal</p></Modal>);
    expect(document.body.querySelectorAll("[data-modal-overlay]")).toHaveLength(1);
    expect(document.body.querySelector(".modal-scrim")?.className).toContain("backdrop-blur-[2px]");
    const css = fs.readFileSync("src/app/globals.css", "utf8");
    expect(css).toContain("::selection");
    expect(css.match(/::selection\s*\{[^}]*\}/)?.[0]).not.toContain("color: transparent");
  });

  it("expands the 30-record trigger and aligns current-week indicators with actual rows", async () => {
    const user = userEvent.setup();
    render(<AttendanceHistorySummary history={[record]} />);
    const trigger = screen.getByRole("button", { name: /30 record terakhir/i });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByText("Pekan Berjalan")).toBeTruthy();
    await user.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByLabelText("Riwayat 30 record terakhir").textContent).toContain("07:05 WIB");
    expect(screen.getByTitle(/Tepat Waktu/)).toBeTruthy();
  });
});
