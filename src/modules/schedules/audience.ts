import { createAdminClient } from "@/lib/supabase/admin";
import type { AudienceConfig } from "./types";

export async function getAudienceUserIds(
  supabase: ReturnType<typeof createAdminClient>,
  config?: AudienceConfig
): Promise<string[]> {
  if (!config || config.scope === "all") {
    const { data } = await supabase.from("profiles").select("id").eq("status", "active");
    return (data || []).map((row: { id: string }) => row.id);
  }
  if (config.scope === "users") return config.userIds || [];
  if (config.scope === "member_type") {
    const { data } = await supabase
      .from("profiles")
      .select("id")
      .eq("status", "active")
      .in("member_type", config.memberTypes || []);
    return (data || []).map((row: { id: string }) => row.id);
  }
  const { data } = await supabase
    .from("team_members")
    .select("user_id")
    .is("valid_to", null)
    .in("team_id", config.teamIds || []);
  return Array.from(new Set((data || []).map((row: { user_id: string }) => row.user_id)));
}
