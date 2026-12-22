"use client";

import * as React from "react";

interface SimulationPillProps {
  onExit: () => void;
}

export function SimulationPill({ onExit }: SimulationPillProps) {
  return (
    <div className="view-enter pointer-events-auto fixed bottom-20 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 whitespace-nowrap rounded-full border border-primary/30 bg-card px-3.5 py-2 text-xs text-on-surface shadow-floating md:bottom-5">
      <span className="flex items-center gap-1.5 font-medium">
        <span className="h-2 w-2 rounded-full bg-success" aria-hidden="true" />
        Simulasi Mode Santri
      </span>
      <button
        type="button"
        onClick={onExit}
        className="rounded-full bg-primary px-3 py-1.5 font-bold text-on-primary transition-transform duration-150 ease-out hover:-translate-y-0.5 active:scale-[0.99]"
      >
        Kembali ke Admin
      </button>
    </div>
  );
}
