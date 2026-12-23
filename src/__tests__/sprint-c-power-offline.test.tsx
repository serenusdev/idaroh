// @vitest-environment jsdom

import * as React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, prefetch: vi.fn() }) }));

import { CommandPalette } from "@/components/layout/command-palette";
import { KeyboardShortcuts } from "@/components/layout/keyboard-shortcuts";
import { QuickReviewDrawer } from "@/components/review/quick-review-drawer";
import { QuickTasrihPass } from "@/components/tasrih/quick-tasrih-pass";
import { deleteOfflineDraft, loadOfflineDraft, saveOfflineDraft } from "@/lib/offline/draft-store";

Object.defineProperty(globalThis, "ResizeObserver", { writable: true, value: class { observe() {} unobserve() {} disconnect() {} } });
HTMLElement.prototype.scrollIntoView = () => {};

vi.mock("idb-keyval", () => {
  const store = new Map<string, unknown>();
  return { set: vi.fn((key: string, value: unknown) => { store.set(key, value); return Promise.resolve(); }), get: vi.fn((key: string) => Promise.resolve(store.get(key))), del: vi.fn((key: string) => { store.delete(key); return Promise.resolve(); }) };
});

const user = { id: "user-1", full_name: "Amin", role: "santri", roles: ["santri"] } as never;

describe("Sprint C power-user and offline foundations", () => {
  beforeEach(() => { push.mockReset(); localStorage.clear(); });

  it("opens and filters the command palette client-side, including empty query", async () => {
    const userEventApi = userEvent.setup();
    render(<CommandPalette user={user} />);
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    expect(screen.getByRole("dialog", { name: "Pencarian modul" })).toBeTruthy();
    await userEventApi.type(screen.getByPlaceholderText(/Lompat ke modul/i), "Presensi");
    expect(screen.getByText("Presensi Harian")).toBeTruthy();
    await userEventApi.clear(screen.getByPlaceholderText(/Lompat ke modul/i));
    expect(screen.queryByText("Modul atau aksi tidak ditemukan.")).toBeNull();
  });

  it("does not run single-letter shortcuts in form controls", () => {
    render(<KeyboardShortcuts />);
    const input = document.createElement("input");
    document.body.appendChild(input);
    input.focus();
    fireEvent.keyDown(input, { key: "c" });
    expect(push).not.toHaveBeenCalled();
    input.remove();
  });

  it("stores, reads and deletes drafts under a user-scoped key", async () => {
    await saveOfflineDraft("user-a", { title: "A" });
    expect((await loadOfflineDraft<{ title: string }>("user-a"))?.data.title).toBe("A");
    expect(await loadOfflineDraft("user-b")).toBeUndefined();
    await deleteOfflineDraft("user-a");
    expect(await loadOfflineDraft("user-a")).toBeUndefined();
  });

  it("renders a lean-qr SVG with expiry and last sync", () => {
    render(<QuickTasrihPass pass={{ verificationUrl: "https://idaroh.test/verify?t=signed", holderName: "Amin", expiresAt: "2026-12-22T16:00:00+07:00", syncedAt: "2026-12-22T10:15:00+07:00" }} offline />);
    expect(document.querySelector("svg path")).toBeTruthy();
    expect(screen.getByText(/Berlaku sampai/i)).toBeTruthy();
    expect(screen.getByText(/Terverifikasi terakhir/i)).toBeTruthy();
  });

  it("renders quick review actions and closes on Escape", async () => {
    const onClose = vi.fn();
    render(<QuickReviewDrawer open item={{ id: "r1", title: "Laporan Amin", authorName: "Amin" }} onClose={onClose} onApprove={vi.fn()} onRevise={vi.fn()} />);
    expect(screen.getByText("Laporan Amin")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Approve/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Revisi/i })).toBeTruthy();
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  });
});
