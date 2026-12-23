"use client";

import * as React from "react";
import { MobileHeader } from "./mobile-header";
import { MobileNav } from "./mobile-nav";
import { DesktopSidebar } from "./desktop-sidebar";
import { DesktopHeader } from "./desktop-header";
import { UserProfile } from "@/lib/auth/types";
import { PushNotificationsInit } from "@/components/notifications/push-notifications-init";
import { IdentityProvider, useIdentity } from "@/components/auth/identity-context";
import { QueryProvider } from "@/components/providers/query-provider";
import { ToastProvider } from "@/components/ui/toast";
import { hasAnyRole } from "@/lib/auth/role-utils";
import dynamic from "next/dynamic";
import { KeyboardShortcuts } from "./keyboard-shortcuts";
import { RouteScrollReset } from "./route-scroll-reset";
import { usePathname } from "next/navigation";

const LazyCommandPalette = dynamic(() => import("./command-palette").then((module) => module.CommandPalette), { ssr: false });

interface AppShellProps {
  children: React.ReactNode;
  user: UserProfile;
}

function AppShellContent({ children }: { children: React.ReactNode }) {
  const { user } = useIdentity();
  const pathname = usePathname();
  const identityCacheKey = `${user.id}:${[user.role, ...(user.roles ?? [])].filter(Boolean).sort().join(",")}`;
  React.useEffect(() => {
    if ("requestIdleCallback" in window) {
      const idle = window.requestIdleCallback(() => void import("./command-palette"));
      return () => window.cancelIdleCallback(idle);
    }
    const timer = globalThis.setTimeout(() => void import("./command-palette"), 600);
    return () => {
      globalThis.clearTimeout(timer);
    };
  }, []);
  return (
    <>
      {/* Same reset the headers already use, extended to the cache: a new session or a new active
          role means a new QueryClient, so no row fetched under the old identity survives (D3). */}
      <QueryProvider key={identityCacheKey}>
        <ToastProvider>
          <div className="min-h-dvh bg-background text-on-surface antialiased flex flex-col">
            <LazyCommandPalette user={user} />
            <KeyboardShortcuts />
            <RouteScrollReset />
            {!hasAnyRole(user, ["wali_santri"]) && <PushNotificationsInit userId={user.id} />}
            {/* Mobile Header & Bottom Navigation */}
            <MobileHeader key={user.id} user={user} />
            <MobileNav user={user} />

            {/* Desktop Persistent Sidebar & Header */}
            <DesktopSidebar user={user} />
            <DesktopHeader key={user.id} user={user} />

            {/* Main Content Area */}
            <main className="app-workspace min-w-0 flex-1 w-full pt-[calc(4rem+env(safe-area-inset-top,0px))] pb-[calc(4rem+env(safe-area-inset-bottom,0px)+0.5rem)] transition-[padding] md:pl-64 md:pt-[72px] md:pb-2" data-route-scroll-container>
              <div className="app-canvas mx-auto min-h-[calc(100dvh-4rem)] w-full max-w-[1440px] min-w-0 px-4 py-5 sm:px-6 md:my-2 md:mr-2 md:min-h-[calc(100dvh-5.5rem)] md:rounded-xl md:px-8 md:py-7 xl:px-10">
                <div className="view-enter" key={pathname}>{children}</div>
              </div>
            </main>
          </div>
        </ToastProvider>
      </QueryProvider>
    </>
  );
}

export function AppShell({ children, user }: AppShellProps) {
  return <IdentityProvider initialUser={user}><AppShellContent>{children}</AppShellContent></IdentityProvider>;
}

