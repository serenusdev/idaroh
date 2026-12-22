import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

describe("API-01 file response security headers", () => {
  it("sets X-Content-Type-Options nosniff on streamed file responses", () => {
    const route = readFileSync("src/app/api/files/[fileId]/route.ts", "utf8");
    expect(route).toContain('"X-Content-Type-Options": "nosniff"');
    expect(route).toContain("return new Response(upstream.body, { status: 200, headers });");
  });
});
