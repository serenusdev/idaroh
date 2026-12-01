import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import tailwindConfig from "../../tailwind.config";

describe("Emerald and Slate design tokens", () => {
  it("maps Tailwind colors to the shared light and dark CSS tokens", () => {
    const colors = tailwindConfig.theme?.extend?.colors as Record<string, Record<string, string> | string>;
    const css = readFileSync(resolve(process.cwd(), "src/app/globals.css"), "utf8");
    expect(colors).toBeDefined();
    expect((colors.primary as Record<string, string>).DEFAULT).toBe("hsl(var(--primary) / <alpha-value>)");
    expect((colors.primary as Record<string, string>).container).toBe("hsl(var(--primary-container) / <alpha-value>)");
    expect((colors.surface as Record<string, string>).DEFAULT).toBe("hsl(var(--surface) / <alpha-value>)");
    expect(colors.background).toBe("hsl(var(--background) / <alpha-value>)");
    expect((colors.accent as Record<string, string>).DEFAULT).toBe("hsl(var(--accent) / <alpha-value>)");
    expect(css).toContain("--background: 210 40% 98%");
    expect(css).toContain("--primary: 160 84% 24%");
    expect(css).toContain("--card: 0 0% 100%");
    expect(css).toContain(".dark {");
    expect(css).toContain("--primary: 158 64% 52%");
  });

  it("configures typography with Hanken Grotesk and IBM Plex Mono", () => {
    const fonts = tailwindConfig.theme?.extend?.fontFamily as Record<string, string[]>;
    expect(fonts).toBeDefined();
    expect(fonts.sans).toContain("Hanken Grotesk");
    expect(fonts.mono).toContain("IBM Plex Mono");
  });
});
