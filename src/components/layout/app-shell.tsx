import * as React from "react";
import { MobileHeader } from "./mobile-header";
import { MobileNav } from "./mobile-nav";
import { DesktopSidebar } from "./desktop-sidebar";
import { DesktopHeader } from "./desktop-header";
import { UserProfile } from "@/lib/auth/types";
import { PushNotificationsInit } from "@/components/notifications/push-notifications-init";
import { IdentityProvider } from "@/components/auth/identity-context";
import { QueryProvider } from "@/components/providers/query-provider";
import { ToastProvider } from "@/components/ui/toast";
import { hasAnyRole } from "@/lib/auth/role-utils";
import { CommandPalette } from "./command-palette";

interface AppShellProps {
  children: React.ReactNode;
  user: UserProfile;
}

export function AppShell({ children, user }: AppShellProps) {
  const identityCacheKey = `${user.id}:${[user.role, ...(user.roles ?? [])].filter(Boolean).sort().join(",")}`;
  return (
    <IdentityProvider initialUser={user}>
      {/* Same reset the headers already use, extended to the cache: a new session or a new active
          role means a new QueryClient, so no row fetched under the old identity survives (D3). */}
      <QueryProvider key={identityCacheKey}>
        <ToastProvider>
          <div className="min-h-dvh bg-background text-on-surface antialiased flex flex-col">
            <CommandPalette user={user} />
            {!hasAnyRole(user, ["wali_santri"]) && <PushNotificationsInit userId={user.id} />}
            {/* Mobile Header & Bottom Navigation */}
            <MobileHeader key={user.id} user={user} />
            <MobileNav user={user} />

            {/* Desktop Persistent Sidebar & Header */}
            <DesktopSidebar user={user} />
            <DesktopHeader key={user.id} user={user} />

            {/* Main Content Area */}
            <main className="app-workspace min-w-0 flex-1 w-full pt-16 pb-24 transition-[padding] md:pl-64 md:pt-[72px] md:pb-2">
              <div className="app-canvas mx-auto min-h-[calc(100dvh-4rem)] w-full max-w-[1440px] min-w-0 px-4 py-5 sm:px-6 md:my-2 md:mr-2 md:min-h-[calc(100dvh-5.5rem)] md:rounded-xl md:px-8 md:py-7 xl:px-10">
                {children}
              </div>
            </main>
          </div>
        </ToastProvider>
      </QueryProvider>
    </IdentityProvider>
  );
}

