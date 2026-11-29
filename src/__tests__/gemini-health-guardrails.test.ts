import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { suggestHealthTriage } from "@/lib/ai/gemini";

const previousKey = process.env.GEMINI_API_KEY;

afterEach(() => {
  if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = previousKey;
});

describe("Gemini health triage guardrails", () => {
  it("keeps manual entry available when the server key is missing", async () => {
    delete process.env.GEMINI_API_KEY;
    const fetcher = vi.fn();
    await expect(suggestHealthTriage("Keluhan sakit kepala sejak pagi", null, fetcher)).resolves.toEqual({ ok: false, code: "AI_UNAVAILABLE" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("forces emergency urgency for red-flag symptoms and removes medication instructions", async () => {
    process.env.GEMINI_API_KEY = "server-test-key";
    const fetcher = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      expect(new Headers(init?.headers).get("x-goog-api-key")).toBe("server-test-key");
      expect(String(_input)).not.toContain("server-test-key");
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({
        summary: "Perlu pemeriksaan segera.",
        urgency: "routine",
        first_aid: ["Istirahat", "Minum obat 500 mg"],
        otc_guidance: ["Berikan obat dengan dosis 10 ml"],
        red_flags: [],
      }) }] } }] }), { status: 200 });
    });
    const result = await suggestHealthTriage("Santri mengalami sesak napas", 37, fetcher);
    expect(result).toMatchObject({ ok: true, data: { urgency: "emergency", red_flags: expect.any(Array), disclaimer: expect.stringContaining("bukan diagnosis") } });
    if (result.ok) {
      expect(result.data.first_aid).toEqual(["Istirahat"]);
      expect(result.data.otc_guidance[0]).toContain("Konsultasikan");
    }
  });

  it("uses manual fallback when the provider response is invalid or times out", async () => {
    process.env.GEMINI_API_KEY = "server-test-key";
    const invalid = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "not-json" }] } }] }), { status: 200 }));
    await expect(suggestHealthTriage("Keluhan sakit kepala", null, invalid)).resolves.toEqual({ ok: false, code: "AI_INVALID_RESPONSE" });
    const timeout = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => { throw new DOMException("timeout", "AbortError"); });
    await expect(suggestHealthTriage("Keluhan sakit kepala", null, timeout)).resolves.toEqual({ ok: false, code: "AI_TIMEOUT" });
  });
});