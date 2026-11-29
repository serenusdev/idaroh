import { serve } from "inngest/next";
import { inngest } from "@/lib/inngest/client";
import { generateReportCardBatch } from "@/lib/inngest/report-card-batch-function";

export const runtime = "nodejs";

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [generateReportCardBatch],
});
