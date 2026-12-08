import * as React from "react";
import { Button } from "./button";
import { Illustration } from "./illustration";
import { cn } from "@/lib/utils";

export interface EmptyStateProps {
  icon?: string;
  illustration?: string;
  /** Accessible alt text for the illustration. If omitted the illustration is
   *  treated as decorative (aria-hidden). Falls back to `title` when provided. */
  illustrationAlt?: string;
  title: string;
  description?: string;
  /** Optional action button. */
  action?: { label: string; onClick: () => void };
  /** @deprecated Use `action` instead. */
  actionLabel?: string;
  /** @deprecated Use `action` instead. */
  onAction?: () => void;
  size?: "sm" | "md" | "lg";
  align?: "left" | "center";
  className?: string;
}

const sizeMap = {
  sm: { illustration: { width: 90, height: 64 }, minHeight: "min-h-[180px]" },
  md: { illustration: { width: 130, height: 90 }, minHeight: "min-h-[260px]" },
  lg: { illustration: { width: 180, height: 128 }, minHeight: "min-h-[320px]" },
};

export function EmptyState({
  icon = "inbox",
  illustration,
  illustrationAlt,
  title,
  description,
  action,
  // legacy props
  actionLabel,
  onAction,
  size = "md",
  align = "center",
  className,
}: EmptyStateProps) {
  // Resolve action from either the new `action` prop or the legacy pair.
  const resolvedAction =
    action ??
    (actionLabel && onAction ? { label: actionLabel, onClick: onAction } : undefined);

  const { illustration: ilSize, minHeight } = sizeMap[size];
  const isCenter = align === "center";

  // Illustration alt: if illustrationAlt is provided it's meaningful; if omitted use empty
  // string so the img is hidden from AT (decorative fallback).
  const imgAlt =
    illustrationAlt !== undefined ? illustrationAlt : illustration ? "" : title;

  return (
    <div
      className={cn(
        "flex flex-col p-8 rounded-xl bg-white border border-dashed border-slate-200 shadow-[0_1px_2px_rgba(15,23,42,0.04)]",
        isCenter ? "items-center justify-center text-center" : "items-start justify-start text-left",
        minHeight,
        className
      )}
    >
      {illustration ? (
        <Illustration
          src={illustration}
          alt={imgAlt}
          width={ilSize.width}
          height={ilSize.height}
          className="mb-3"
        />
      ) : (
        <div className="w-12 h-12 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-700 mb-3">
          <span className="material-symbols-outlined text-[28px]">{icon}</span>
        </div>
      )}
      <h4 className="font-headline-sm text-base font-semibold text-slate-900 mb-1">
        {title}
      </h4>
      {description && (
        <p className="font-body-sm text-sm text-slate-600 max-w-sm mb-4">
          {description}
        </p>
      )}
      {resolvedAction && (
        <Button variant="primary" size="default" onClick={resolvedAction.onClick}>
          {resolvedAction.label}
        </Button>
      )}
    </div>
  );
}
