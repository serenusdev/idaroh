"use client";

import * as React from "react";

/**
 * Dark mode toggle using localStorage + class on <html>.
 * Tailwind darkMode: "class" is already configured.
 */
export type AppTheme = "light" | "dark" | "khidmat";

function applyTheme(theme: AppTheme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
  document.documentElement.classList.toggle("khidmat", theme === "khidmat");
  localStorage.setItem("theme", theme);
}

export function DarkModeToggle({ className }: { className?: string }) {
  const [theme, setTheme] = React.useState<AppTheme>("light");

  React.useEffect(() => {
    const stored = localStorage.getItem("theme");
    // Light is the deliberate product default. Dark mode is an explicit user choice.
    const nextTheme: AppTheme = stored === "dark" || stored === "khidmat" ? stored : "light";
    applyTheme(nextTheme);
    setTheme(nextTheme);
  }, []);

  const toggle = () => {
    const next: AppTheme = theme === "light" ? "dark" : theme === "dark" ? "khidmat" : "light";
    setTheme(next);
    applyTheme(next);
  };

  const label = theme === "light" ? "Aktifkan mode gelap" : theme === "dark" ? "Aktifkan mode khidmat" : "Aktifkan mode terang";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={`Mode ${theme[0].toUpperCase()}${theme.slice(1)}`}
      className={className}
    >
      {/* Sun / moon using SVG to avoid font subset constraints */}
      {theme === "dark" ? (
        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4"/><line x1="12" y1="2" x2="12" y2="4"/><line x1="12" y1="20" x2="12" y2="22"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="2" y1="12" x2="4" y2="12"/><line x1="20" y1="12" x2="22" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>
        </svg>
      ) : theme === "khidmat" ? (
        <span aria-hidden="true" className="text-lg">☾</span>
      ) : (
        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>
        </svg>
      )}
    </button>
  );
}
