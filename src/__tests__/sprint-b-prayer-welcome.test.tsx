// @vitest-environment jsdom

import * as React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, beforeEach, vi } from "vitest";
import { getFallbackPrayerTimes } from "@/lib/prayer/fallback";
import { getHijriDate, getSunnahDayBadge } from "@/lib/prayer/hijri";
import { getSolarArcPosition, getTimePhase } from "@/lib/prayer/solar-math";
import { SolarArcWidget } from "@/components/prayer/solar-arc-widget";
import { AdaptiveActionCard } from "@/components/dashboard/adaptive-action-card";
import { MorningBriefModal } from "@/components/dashboard/morning-brief-modal";
import type { PrayerSchedule } from "@/lib/prayer/types";

const schedule: PrayerSchedule = {
  dateWib: "2026-12-22",
  cityLabel: "Cirebon",
  source: "myquran_kemenag",
  fajr: "04:00",
  sunrise: "05:20",
  dhuhr: "11:45",
  asr: "15:05",
  maghrib: "17:55",
  isha: "19:10",
};

describe("Sprint B prayer, welcome, and adaptive dashboard", () => {
  beforeEach(() => window.localStorage.clear());

  it("maps the four WIB time phases and clamps Solar Arc progress", () => {
    expect(getTimePhase(new Date("2026-12-21T21:00:00Z"))).toBe("fajr");
    expect(getTimePhase(new Date("2026-12-21T02:00:00Z"))).toBe("day");
    expect(getTimePhase(new Date("2026-12-21T09:00:00Z"))).toBe("dusk");
    expect(getTimePhase(new Date("2026-12-21T12:00:00Z"))).toBe("night");

    const fajr = new Date("2026-12-21T21:00:00Z");
    const isha = new Date("2026-12-22T12:00:00Z");
    const before = getSolarArcPosition(new Date("2026-12-21T20:00:00Z"), fajr, isha);
    const after = getSolarArcPosition(new Date("2026-12-22T13:00:00Z"), fajr, isha);
    expect(before.progress).toBe(0);
    expect(after.progress).toBe(1);
    expect(before.x).toBeCloseTo(55);
    expect(before.y).toBeCloseTo(105);
  });

  it("produces six valid Cirebon fallback prayer times", () => {
    const fallback = getFallbackPrayerTimes(new Date("2026-12-22T04:00:00Z"));
    for (const time of [fallback.fajr, fallback.sunrise, fallback.dhuhr, fallback.asr, fallback.maghrib, fallback.isha]) {
      expect(time).toMatch(/^\d{2}:\d{2}$/);
    }
    expect(fallback.source).toBe("adhan_fallback");
  });

  it("supports Hijri offset and excludes fasting badges on protected days", () => {
    const date = new Date("2026-12-22T04:00:00Z");
    const current = getHijriDate(date, 0);
    const next = getHijriDate(date, 1);
    expect(next.label).not.toBe(current.label);

    expect(getSunnahDayBadge(date, 5, 9)).toBeNull();
    expect(getSunnahDayBadge(date, 1, 10)).toBeNull();
    expect(getSunnahDayBadge(date, 12, 12)).toBeNull();
    expect(getSunnahDayBadge(date, 13, 8)?.kind).toBe("ayyamul-bidh");
  });

  it("renders Solar Arc SVG, next prayer, and source credit", () => {
    render(<SolarArcWidget schedule={schedule} now={new Date("2026-12-22T01:00:00Z")} />);
    expect(screen.getByRole("img", { name: "Progres lintasan matahari" })).toBeTruthy();
    expect(screen.getByText(/Dzuhur 11:45/)).toBeTruthy();
    expect(screen.getByText(/Kemenag RI/)).toBeTruthy();
    expect(document.querySelector("circle")).toBeTruthy();
  });

  it("switches AdaptiveActionCard between on-time, late, and daily progress", async () => {
    const user = userEvent.setup();
    const onCheckIn = vi.fn();
    const onOpenLeave = vi.fn();
    const { rerender } = render(<AdaptiveActionCard checkedIn={false} now={new Date("2026-12-22T01:00:00Z")} onCheckIn={onCheckIn} onOpenLeave={onOpenLeave} />);
    expect(screen.getByText("Presensi Tepat Waktu")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Presensi Tepat Waktu" }));
    expect(onCheckIn).toHaveBeenCalledOnce();

    rerender(<AdaptiveActionCard checkedIn={false} now={new Date("2026-12-22T02:00:00Z")} onCheckIn={onCheckIn} onOpenLeave={onOpenLeave} />);
    expect(screen.getByText("Presensi Terlambat")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Ajukan Izin / Sakit" }));
    expect(onOpenLeave).toHaveBeenCalledOnce();

    rerender(<AdaptiveActionCard checkedIn now={new Date("2026-12-22T02:00:00Z")} onCheckIn={onCheckIn} onOpenLeave={onOpenLeave} />);
    expect(screen.getByText("Progres Harian Santri")).toBeTruthy();
  });

  it("shows Morning Brief once per user and WIB date", async () => {
    const user = userEvent.setup();
    const props = { userId: "user-1", userName: "Amin", prayerSchedule: schedule, checkedIn: false };
    const first = render(<MorningBriefModal {...props} />);
    await waitFor(() => expect(screen.getByRole("dialog")).toBeTruthy());
    await user.click(screen.getByRole("button", { name: "Mulai Hari Ini" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    first.unmount();

    render(<MorningBriefModal {...props} />);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
