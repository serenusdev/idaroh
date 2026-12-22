"use client";

import * as React from "react";
import { createClient } from "@/lib/supabase/client";

export function createDebouncedNotificationTrigger(callback: () => void, delayMs = 275) {
  let timer: ReturnType<typeof globalThis.setTimeout> | null = null;
  const trigger = () => {
    if (timer !== null) globalThis.clearTimeout(timer);
    timer = globalThis.setTimeout(() => {
      timer = null;
      callback();
    }, delayMs);
  };
  const cancel = () => {
    if (timer !== null) globalThis.clearTimeout(timer);
    timer = null;
  };
  return { trigger, cancel };
}

export function useNotificationChanges(userId: string | undefined, onChange: () => void) {
  const instanceId = React.useId();
  const callbackRef = React.useRef(onChange);
  React.useEffect(() => {
    callbackRef.current = onChange;
  }, [onChange]);

  React.useEffect(() => {
    if (!userId) return;
    const refresh = () => callbackRef.current();
    const scheduler = createDebouncedNotificationTrigger(refresh);
    const trigger = scheduler.trigger;

    let supabase: ReturnType<typeof createClient> | null = null;
    let channel: ReturnType<ReturnType<typeof createClient>["channel"]> | null = null;
    let retryTimer: number | null = null;
    let retryAttempt = 0;
    let disposed = false;

    const scheduleRetry = (status: string) => {
      if (disposed || retryAttempt >= 3 || retryTimer !== null) return;
      const delays = [1000, 3000, 10000];
      const delay = delays[retryAttempt++] ?? 10000;
      console.warn(`[notifications] realtime channel ${status}; retrying in ${delay}ms`);
      retryTimer = window.setTimeout(() => {
        retryTimer = null;
        if (!disposed) channel?.subscribe();
      }, delay);
    };
    try {
      supabase = createClient();
      channel = supabase
        .channel(`notifications:${userId}:${instanceId}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
          trigger
        )
        .subscribe((status) => {
          if (status === "SUBSCRIBED") {
            retryAttempt = 0;
            trigger();
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            scheduleRetry(status);
          }
        });
    } catch (error) {
      console.error("[notifications] realtime subscription unavailable:", error);
    }

    window.addEventListener("focus", trigger);
    window.addEventListener("online", trigger);
    window.addEventListener("notifications:changed", trigger);

    return () => {
      window.removeEventListener("focus", trigger);
      window.removeEventListener("online", trigger);
      disposed = true;
      scheduler.cancel();
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      if (supabase && channel) void supabase.removeChannel(channel);
    };
  }, [userId, instanceId]);
}
