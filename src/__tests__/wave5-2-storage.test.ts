import { generateKeyPairSync } from "node:crypto";
import { readFileSync } from "node:fs";
import { zipSync, strToU8 } from "fflate";
import { afterEach, describe, expect, it, vi } from "vitest";
import { googleDriveStorageAdapter } from "@/lib/storage/gdrive";
import { parseXlsx } from "@/modules/report-cards/parser";
import { extractReportRowsFromImage } from "@/modules/report-cards/smart-scan";

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.GDRIVE_SERVICE_ACCOUNT_JSON;
  delete process.env.GDRIVE_CLIENT_ID;
  delete process.env.GDRIVE_CLIENT_SECRET;
  delete process.env.GDRIVE_REFRESH_TOKEN;
  delete process.env.GDRIVE_ROOT_FOLDER_ID;
  delete process.env.GEMINI_API_KEY;
});

describe("Wave 5.2 storage and Smart Scan contracts", () => {
  it("reads XLSX rows without using a Supabase storage API", () => {
    const body = zipSync({ "xl/worksheets/sheet1.xml": strToU8('<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>nis</t></is></c><c r="B1" t="inlineStr"><is><t>full_name</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>NIS-9</t></is></c><c r="B2" t="inlineStr"><is><t>Ahmad</t></is></c></row></sheetData></worksheet>') });
    expect(parseXlsx(body)[0]).toMatchObject({ nis: "NIS-9", fullName: "Ahmad" });
  });

  it("falls back to manual review when Gemini is not configured", async () => {
    const result = await extractReportRowsFromImage(new Uint8Array([1, 2, 3]), "image/jpeg", vi.fn());
    expect(result).toEqual({ rows: [], mode: "manual-review-required" });
  });

  it("extracts structured rows through a mocked Gemini response", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '[{"full_name":"Ahmad"}]' }] } }] }), { status: 200 }));
    const result = await extractReportRowsFromImage(new Uint8Array([1, 2, 3]), "image/jpeg", fetcher);
    expect(fetcher).toHaveBeenCalledOnce();
    expect(result).toMatchObject({ mode: "gemini", rows: [{ fullName: "Ahmad", confidence: 0.9 }] });
  });

  it("uploads through mocked Google Drive REST calls", async () => {
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });
    process.env.GDRIVE_SERVICE_ACCOUNT_JSON = JSON.stringify({ client_email: "test@example.iam.gserviceaccount.com", private_key: privateKey });
    process.env.GDRIVE_ROOT_FOLDER_ID = "root-folder";
    const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "https://oauth2.googleapis.com/token") return new Response(JSON.stringify({ access_token: "token", expires_in: 3600 }), { status: 200 });
      if (url.includes("/upload/drive/")) return new Response(JSON.stringify({ id: "file-1", name: "raw.csv", size: "3", mimeType: "text/csv" }), { status: 200 });
      if (url.includes("/files?") && init?.method !== "POST") return new Response(JSON.stringify({ files: [] }), { status: 200 });
      if (url.includes("/files?") && init?.method === "POST") return new Response(JSON.stringify({ id: "folder-1" }), { status: 200 });
      return new Response(JSON.stringify({ id: "file-1", name: "raw.csv", size: "3", mimeType: "text/csv" }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetcher);
    const uploaded = await googleDriveStorageAdapter.upload({ category: "raw-imports", path: "2026/raw.csv", body: new Uint8Array([1, 2, 3]), mimeType: "text/csv" });
    expect(uploaded).toMatchObject({ id: "file-1", path: "2026/raw.csv", byteSize: 3 });
    expect(fetcher).toHaveBeenCalled();
    const driveUrls = fetcher.mock.calls.map(([input]) => String(input)).filter((url) => !url.includes("oauth2.googleapis.com/token"));
    expect(driveUrls.some((url) => url.includes("supportsAllDrives=true"))).toBe(true);
    expect(driveUrls.some((url) => url.includes("includeItemsFromAllDrives=true"))).toBe(true);
  });

  it("prefers OAuth refresh-token credentials and caches the owner token for Shared Drive requests", async () => {
    process.env.GDRIVE_CLIENT_ID = "owner-client-id";
    process.env.GDRIVE_CLIENT_SECRET = "owner-client-secret";
    process.env.GDRIVE_REFRESH_TOKEN = "owner-refresh-token";
    process.env.GDRIVE_ROOT_FOLDER_ID = "root-folder";
    const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "https://oauth2.googleapis.com/token") return new Response(JSON.stringify({ access_token: "owner-access-token", expires_in: 3600 }), { status: 200 });
      if (url.includes("/upload/drive/")) return new Response(JSON.stringify({ id: "owner-file", name: "report.pdf", size: "3", mimeType: "application/pdf" }), { status: 200 });
      if (url.includes("/files?") && init?.method !== "POST") return new Response(JSON.stringify({ files: [{ id: "existing-folder", name: "folder" }] }), { status: 200 });
      return new Response(JSON.stringify({ id: "existing-folder" }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetcher);

    const first = await googleDriveStorageAdapter.upload({ category: "rapor", path: "term-1/report.pdf", body: new Uint8Array([1, 2, 3]), mimeType: "application/pdf" });
    const second = await googleDriveStorageAdapter.upload({ category: "rapor", path: "term-1/report-2.pdf", body: new Uint8Array([4]), mimeType: "application/pdf" });

    expect(first.id).toBe("owner-file");
    expect(second.id).toBe("owner-file");
    const tokenRequests = fetcher.mock.calls.filter(([input]) => String(input) === "https://oauth2.googleapis.com/token");
    expect(tokenRequests).toHaveLength(1);
    const tokenBody = tokenRequests[0]?.[1]?.body as URLSearchParams;
    expect(tokenBody.get("grant_type")).toBe("refresh_token");
    expect(tokenBody.get("refresh_token")).toBe("owner-refresh-token");
    const driveCalls = fetcher.mock.calls.filter(([input]) => !String(input).includes("oauth2.googleapis.com/token"));
    expect(driveCalls.every(([, init]) => new Headers(init?.headers).get("authorization") === "Bearer owner-access-token")).toBe(true);
    expect(driveCalls.some(([input]) => String(input).includes("supportsAllDrives=true"))).toBe(true);
    expect(driveCalls.some(([input]) => String(input).includes("includeItemsFromAllDrives=true"))).toBe(true);
  });

  it("rejects partial OAuth configuration instead of silently switching Drive accounts", async () => {
    process.env.GDRIVE_CLIENT_ID = "owner-client-id";
    process.env.GDRIVE_ROOT_FOLDER_ID = "root-folder";
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);

    await expect(googleDriveStorageAdapter.upload({ category: "rapor", path: "report.pdf", body: new Uint8Array([1]), mimeType: "application/pdf" })).rejects.toThrow("harus dikonfigurasi bersama");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("marks avatars public_cached and keeps private files out of shared cache", () => {
    const iamActions = readFileSync("src/modules/iam/actions.ts", "utf8");
    const fileRoute = readFileSync("src/app/api/files/[fileId]/route.ts", "utf8");
    expect(iamActions).toContain('visibility: "public_cached"');
    expect(fileRoute).toContain('file.visibility === "public_cached"');
    expect(fileRoute).toContain('"private, no-store, max-age=0"');
    expect(fileRoute).toContain('"Berkas sementara tidak dapat diambil."');
    expect(fileRoute).toContain('console.error("[files] upstream download failed", error)');
  });
});
