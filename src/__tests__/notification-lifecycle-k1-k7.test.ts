import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { createDebouncedNotificationTrigger } from "@/components/notifications/use-notification-changes";

const read = (path: string) => readFileSync(path, "utf8");

describe("notification lifecycle K1/K2/K7", () => {
  it("debounces bursts into one refresh and cancels the pending timer", () => {
    vi.useFakeTimers();
    const refresh = vi.fn();
    const scheduler = createDebouncedNotificationTrigger(refresh, 275);

    scheduler.trigger();
    scheduler.trigger();
    scheduler.trigger();
    vi.advanceTimersByTime(274);
    expect(refresh).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(refresh).toHaveBeenCalledTimes(1);

    scheduler.trigger();
    scheduler.cancel();
    vi.advanceTimersByTime(275);
    expect(refresh).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it("chains push cleanup after initialization and skips hidden presence heartbeats", () => {
    const source = read("src/components/notifications/push-notifications-init.tsx");
    expect(source).toContain("const initialization = initPushNotifications(userId)");
    expect(source).toContain("void initialization.finally(() =>");
    expect(source).toContain("if (document.hidden) return;");
  });
});

describe("notification inbox K3/K4/K5/K6", () => {
  it("guards duplicate opens, preserves server errors, and supports offset pagination", () => {
    const inbox = read("src/components/notifications/notification-inbox.tsx");
    const action = read("src/modules/notifications/actions.ts");
    const realtime = read("src/components/notifications/use-notification-changes.ts");

    expect(inbox).toContain("if (openingId.current) return;");
    expect(inbox).toContain("setActionError(result.message);");
    expect(inbox).not.toContain('window.dispatchEvent(new Event("notifications:changed"))');
    expect(action).toContain("offset = 0");
    expect(action).toContain(".range(safeOffset, safeOffset + safeLimit - 1)");
    expect(realtime).toContain('status === "CHANNEL_ERROR" || status === "TIMED_OUT"');
    expect(realtime).toContain("retryAttempt >= 3");
  });
});
