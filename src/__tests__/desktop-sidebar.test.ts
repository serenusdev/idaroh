import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("DesktopSidebar navigation", () => {
  it("renders the Resource Library link", () => {
    const source = readFileSync(resolve(__dirname, "../components/layout/desktop-sidebar.tsx"), "utf8");
    expect(source).toContain('{ label: "Resource Library", href: "/resources", icon: "library_books" }');
  });
});
