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

interface AppShellProps {
  children: React.ReactNode;
  user: UserProfile;
}

export function AppShell({ children, user }: AppShellProps) {
  return (
    <IdentityProvider initialUser={user}>
      {/* Same reset the headers already use, extended to the cache: a new session or a new active
          role means a new QueryClient, so no row fetched under the old identity survives (D3). */}
      <QueryProvider key={`${user.id}:${user.role}`}>
        <ToastProvider>
          <div className="min-h-screen bg-background text-on-surface antialiased flex flex-col">
            {!hasAnyRole(user, ["wali_santri"]) && <PushNotificationsInit userId={user.id} />}
            {/* Mobile Header & Bottom Navigation */}
            <MobileHeader key={user.id} user={user} />
            <MobileNav user={user} />

            {/* Desktop Persistent Sidebar & Header */}
            <DesktopSidebar user={user} />
            <DesktopHeader key={user.id} user={user} />

            {/* Main Content Area */}
            <main className="flex-1 w-full pt-16 pb-24 md:pb-8 md:pl-64 transition-all">
              <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 md:py-6">
                {children}
              </div>
            </main>
          </div>
        </ToastProvider>
      </QueryProvider>
    </IdentityProvider>
  );
}

