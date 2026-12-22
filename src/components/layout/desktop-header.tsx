"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { formatOperationalDateTime } from "@/lib/utils";
import { getWorkspaceTitle } from "@/components/layout/route-titles";
import { UserProfile } from "@/lib/auth/types";
import { Avatar } from "@/components/ui/avatar";
import { DarkModeToggle } from "@/components/ui/dark-mode-toggle";
import { getUnreadNotificationCountAction } from "@/modules/notifications/actions";
import { useNotificationChanges } from "@/components/notifications/use-notification-changes";
import { getRoleLabels } from "@/lib/auth/role-utils";
import { hasAnyRole } from "@/lib/auth/role-utils";

interface DesktopHeaderProps {
  user: UserProfile;
}

export function DesktopHeader({ user }: DesktopHeaderProps) {
  const isGuardian = hasAnyRole(user, ["wali_santri"]);
  const pathname = usePathname();
  const [currentDateTime, setCurrentDateTime] = React.useState<string>(
    formatOperationalDateTime()
  );
  const [unreadCount, setUnreadCount] = React.useState(0);
  const countVersion = React.useRef(0);

  React.useEffect(() => {
    // Update live clock every minute
    const interval = setInterval(() => {
      setCurrentDateTime(formatOperationalDateTime());
    }, 60000);
    return () => clearInterval(interval);
  }, []);

  const refreshUnread = React.useCallback(() => {
    if (isGuardian) return;
    const version = ++countVersion.current;
    getUnreadNotificationCountAction()
      .then((count) => { if (version === countVersion.current) setUnreadCount(count); })
      .catch((error) => console.error("[notifications] unread count failed:", error));
  }, [isGuardian]);

  React.useEffect(() => {
    refreshUnread();
    return () => { countVersion.current += 1; };
  }, [pathname, refreshUnread]);

  useNotificationChanges(isGuardian ? undefined : user.id, refreshUnread);

  const roleLabels = getRoleLabels(user);

  return (
    <header className="app-shell-chrome hidden md:flex h-16 fixed top-0 right-0 left-64 z-30 border-b px-6 items-center justify-between">
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-on-surface">{getWorkspaceTitle(pathname, user)}</p>
        <p className="truncate text-xs text-muted-foreground">{user.team_name || "Pondok Quran Abdurrahman bin Auf"}</p>
      </div>
      <div className="flex items-center gap-4">
        {/* Live Server Clock */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 text-muted-foreground text-[12px] tabular-nums px-2 py-1">
            <span className="material-symbols-outlined text-[15px]">schedule</span>
            <span>{currentDateTime}</span>
          </div>
        </div>

        {/* Notifications */}
        {!isGuardian && <Link
          href="/notifikasi"
          type="button"
          aria-label="Notifikasi Operasional"
          className="relative w-10 h-10 flex items-center justify-center rounded-lg text-on-surface-variant hover:text-primary hover:bg-muted transition-colors"
        >
          <span className="material-symbols-outlined text-[22px]">notifications</span>
          {unreadCount > 0 && <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-error ring-2 ring-card" aria-label={`${unreadCount} notifikasi belum dibaca`} />}
        </Link>}

        {/* Dark mode toggle */}
        <DarkModeToggle className="w-10 h-10 flex items-center justify-center rounded-lg text-on-surface-variant hover:text-primary hover:bg-muted transition-colors" />

        {/* User Mini Profile Link to Profile Page */}
        <Link
          href={isGuardian ? "/wali" : "/settings/profile"}
          className="flex items-center gap-2 pl-2 border-l border-border hover:opacity-80 transition-opacity"
          title={isGuardian ? "Buka Portal Wali" : "Buka Pengaturan Profil Saya"}
        >
          <Avatar
            src={user.avatar_url}
            cacheKey={user.updated_at}
            alt={user.full_name}
            fallback={user.full_name}
            size="md"
          />
          <div className="flex flex-col text-left">
            <span className="font-label-md text-[13px] text-on-surface leading-tight font-medium hover:text-primary">
              {user.full_name}
            </span>
            <span
              className="font-body-sm text-[11px] text-muted-foreground leading-tight"
              title={roleLabels.join(", ")}
            >
              {roleLabels[0] ?? "Tanpa peran"}{roleLabels.length > 1 ? ` +${roleLabels.length - 1}` : ""}
            </span>
            {user.team_name && <span className="font-body-sm text-[10px] text-muted-foreground/80 leading-tight">{user.team_name}</span>}
          </div>
        </Link>
      </div>
    </header>
  );
}

