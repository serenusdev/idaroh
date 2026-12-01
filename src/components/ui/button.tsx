import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-body-md font-label-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 select-none",
  {
    variants: {
      variant: {
        primary:
          "bg-primary hover:bg-primary/90 active:bg-primary",
        default:
          "bg-primary hover:bg-primary/90 active:bg-primary",
        secondary:
          "bg-secondary-container hover:bg-secondary-fixed active:bg-secondary-container",
        outline:
          "border border-border bg-card hover:bg-accent/40 hover:text-primary",
        ghost:
          "hover:bg-accent/40 hover:text-primary",
        destructive:
          "bg-destructive hover:bg-destructive/90",
        success:
          "bg-success hover:bg-success/90",
        accent:
          "bg-accent hover:bg-accent/80",
      },
      size: {
        default: "h-12 px-4 py-2 min-h-[44px]",
        sm: "h-11 px-3 text-label-sm min-h-[44px] sm:h-9 sm:min-h-[36px]",
        lg: "h-[52px] px-6 text-body-md min-h-[48px]",
        icon: "h-12 w-12 min-h-[44px] min-w-[44px] rounded-full p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

const buttonTextColors = {
  primary: "hsl(var(--primary-foreground))",
  default: "hsl(var(--primary-foreground))",
  secondary: "hsl(var(--on-secondary-container))",
  outline: "hsl(var(--foreground))",
  ghost: "hsl(var(--on-surface-variant))",
  destructive: "hsl(var(--destructive-foreground))",
  success: "hsl(var(--success-foreground))",
  accent: "hsl(var(--accent-foreground))",
} as const;

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  isLoading?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, isLoading, children, disabled, style, ...props }, ref) => {
    return (
      <button
        className={cn(buttonVariants({ variant, size }), className)}
        style={{ color: buttonTextColors[variant ?? "default"], ...style }}
        ref={ref}
        disabled={disabled || isLoading}
        aria-busy={isLoading || undefined}
        {...props}
      >
        {isLoading ? (
          <>
            <span className="inline-block w-4 h-4 border-2 border-current border-t-transparent rounded-full motion-safe:animate-spin mr-1" />
            <span>Memproses...</span>
          </>
        ) : (
          children
        )}
      </button>
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };

