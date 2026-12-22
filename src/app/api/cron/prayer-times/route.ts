import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { syncPrayerTimesMonth } from "@/lib/prayer/sync";

export const dynamic = "force-dynamic";

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const provided = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || "";
  if (!secret || !provided) return false;
  const expected = Buffer.from(secret);
  const actual = Buffer.from(provided);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export async function GET(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const result = await syncPrayerTimesMonth();
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    console.error("Prayer schedule cache write failed:", error);
    return NextResponse.json({ error: "Prayer schedule cache could not be updated" }, { status: 500 });
  }
}
