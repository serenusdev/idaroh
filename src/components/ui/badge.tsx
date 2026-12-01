import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-label-sm font-label-sm transition-colors select-none",
  {
    variants: {
      variant: {
        default:
          "bg-secondary-container text-on-secondary-container",
        tepat_waktu:
          "bg-success/10 text-success",
        toleransi:
          "bg-warning/10 text-warning",
        terlambat:
          "bg-destructive/10 text-destructive",
        menunggu:
          "bg-warning/10 text-warning",
        disetujui:
          "bg-success/10 text-success",
        perlu_tindakan:
          "bg-error-container text-on-error-container",
        outline:
          "border border-border text-foreground bg-card",
        secondary:
          "bg-secondary-container text-on-secondary-container",
        tag:
          "bg-muted text-muted-foreground text-xs font-medium",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {
  icon?: string;
}

function Badge({ className, variant, icon, children, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props}>
      {icon && (
        <span className="material-symbols-outlined text-[13px] leading-none">
          {icon}
        </span>
      )}
      <span>{children}</span>
    </div>
  );
}

export { Badge, badgeVariants };

