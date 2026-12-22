'use client';

import { useEffect } from 'react';
import { initPushNotifications, cleanupPushNotifications } from '@/lib/notifications';
import { touchPresenceAction } from '@/modules/people/actions';

interface PushNotificationsInitProps {
  userId: string;
}

export function PushNotificationsInit({ userId }: PushNotificationsInitProps) {
  useEffect(() => {
    let cancelled = false;
    const touchPresenceIfVisible = () => {
      if (document.hidden) return;
      void touchPresenceAction();
    };
    const initialization = initPushNotifications(userId).catch((error: unknown) => {
      console.error('[FCM] Push initialization failed', error instanceof Error ? error.message : 'Unknown initialization error');
    });

    touchPresenceIfVisible();
    const heartbeat = window.setInterval(() => {
      touchPresenceIfVisible();
    }, 5 * 60 * 1000);
    return () => {
      cancelled = true;
      window.clearInterval(heartbeat);
      // Cleanup is chained after init so a late registration cannot outlive this component.
      void initialization.finally(() => {
        if (cancelled) void cleanupPushNotifications();
      });
    };
  }, [userId]);

  return null;
}
