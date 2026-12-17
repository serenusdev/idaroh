import { existsSync, readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { canDispatchInngestEvents } from "@/lib/inngest/client";

const previousEventKey = process.env.INNGEST_EVENT_KEY;
const previousDev = process.env.INNGEST_DEV;

afterEach(() => {
  if (previousEventKey === undefined) delete process.env.INNGEST_EVENT_KEY;
  else process.env.INNGEST_EVENT_KEY = previousEventKey;
  if (previousDev === undefined) delete process.env.INNGEST_DEV;
  else process.env.INNGEST_DEV = previousDev;
});

describe("durable report batch contract", () => {
  it("pins Inngest and safely disables queue dispatch without local or production credentials", () => {
    const packageJson = JSON.parse(readFileSync("package.json", "utf8")) as { dependencies: Record<string, string> };
    expect(packageJson.dependencies.inngest).toMatch(/^\d+\.\d+\.\d+$/);
    delete process.env.INNGEST_EVENT_KEY;
    delete process.env.INNGEST_DEV;
    expect(canDispatchInngestEvents()).toBe(false);
    process.env.INNGEST_DEV = "1";
    expect(canDispatchInngestEvents()).toBe(true);
    process.env.INNGEST_EVENT_KEY = "local-test-key";
    expect(canDispatchInngestEvents()).toBe(true);
  });

  it("uses durable ten-item steps, stable event identity, and non-PII step outputs", () => {
    const batch = readFileSync("src/lib/inngest/report-card-batch-function.ts", "utf8");
    const actions = readFileSync("src/modules/report-cards/actions.ts", "utf8");
    const route = readFileSync("src/app/api/inngest/route.ts", "utf8");
    const batchHelpers = readFileSync("src/lib/inngest/report-batch.ts", "utf8");
    expect(batchHelpers).toContain("REPORT_BATCH_CHUNK_SIZE = 10");
    expect(batch).toContain("idempotency: \"event.data.jobId\"");
    expect(batch).toContain("chunk(plan.cardIds)");
    expect(actions).toContain("data: { jobId: job.id, actorId: actor.id }");
    expect(batch).toContain("files.push({ reportCardId: item.id, gdriveFileId: stored.gdriveFileId })");
    expect(route).toContain("serve({");
    expect(route).toContain("generateReportCardBatch");
  });

  it("removes the retired report-card ingest endpoint", () => {
    expect(existsSync("src/app/api/report-cards/ingest/route.ts")).toBe(false);
  });

  it("keeps the dormant worker storage contract intact", () => {
    const worker = readFileSync("src/lib/inngest/report-card-batch-function.ts", "utf8");
    expect(worker).toContain("storageAdapter.upload");
    expect(worker).toContain("storageAdapter.createArchive");
    expect(worker).not.toContain("supabase.storage");
  });
});
