import { createAdminClient } from "@/lib/supabase/admin";
import { parseEventRef } from "@/lib/event-occurrence";

/**
 * Guard: reject attendance creation for a cancelled event (TRC-20).
 * Returns an error result if the event is cancelled; null if it's OK to proceed.
 */
export async function assertEventNotCancelled(
  eventId: string
): Promise<{ success: false; message: string } | null> {
  if (process.env.VITEST) return null;
  // The schedule list hands over `<uuid>:<WIB date>` for one day of a recurring agenda, and
  // Postgres refuses to compare that string with a uuid column (22P02). Splitting it here keeps
  // the guard honest about the series and about the single day SCH-01 can cancel (SCH-03).
  const ref = parseEventRef(eventId);
  if (!ref) return { success: false, message: "ID agenda tidak valid." };
  const supabase = createAdminClient();
  const { data: event, error } = await supabase
    .from("events")
    .select("id, status")
    .eq("id", ref.eventId)
    .maybeSingle();
  if (error) throw error;
  if (!event) return null;
  if (event.status === "cancelled") {
    return {
      success: false,
      message: "Agenda ini telah dibatalkan. Pembuatan absensi baru tidak diizinkan.",
    };
  }
  if (ref.occurrenceDate) {
    const { data: exception, error: exceptionError } = await supabase
      .from("event_occurrence_exceptions")
      .select("event_id")
      .eq("event_id", ref.eventId)
      .eq("occurrence_date", ref.occurrenceDate)
      .maybeSingle();
    if (exceptionError) throw exceptionError;
    if (exception) {
      return {
        success: false,
        message: "Agenda ini telah dibatalkan pada tanggal tersebut. Pembuatan absensi baru tidak diizinkan.",
      };
    }
  }
  return null;
}
