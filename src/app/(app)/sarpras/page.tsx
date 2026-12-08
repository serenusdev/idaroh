import { getJakartaTime, requireRole } from "@/lib/auth/guards";
import { hasAnyRole } from "@/lib/auth/role-utils";
import { getReadOnlyDb } from "@/lib/db/reader";
import { createClient } from "@/lib/supabase/server";
import FacilityWorkspace from "@/modules/facilities/facility-workspace";

export const dynamic = "force-dynamic";

export default async function FacilitiesPage() {
  const user = await requireRole(["pengurus", "koordinator"]);
  const canManageAssets = hasAnyRole(user, ["pengurus"]);
  const requireTeamScope = hasAnyRole(user, ["koordinator"]) && !canManageAssets;
  const teams = canManageAssets
    ? await getReadOnlyDb().selectFrom("teams").select(["id", "name"]).where("status", "=", "active").orderBy("name").execute()
    : requireTeamScope
      ? await getReadOnlyDb().selectFrom("team_members")
        .innerJoin("teams", "teams.id", "team_members.team_id")
        .select(["teams.id", "teams.name"])
        .where("team_members.user_id", "=", user.id)
        .where("team_members.team_role", "=", "coordinator")
        .where("team_members.valid_from", "<=", getJakartaTime().dateStr)
        .where("team_members.valid_to", "is", null)
        .where("teams.status", "=", "active")
        .orderBy("teams.name")
        .execute()
      : [];
  const supabase = await createClient();
  const [{ data: assets, error: assetError }, { data: tickets, error: ticketError }] = await Promise.all([
    supabase.from("facility_assets").select("id,asset_name,asset_category,location,team_id,quantity,condition,status").order("asset_name"),
    supabase.from("facility_tickets").select("id,asset_id,team_id,title,description,location,classification,urgency,status,evidence_file_id,resolution,created_at").order("created_at", { ascending: false }).limit(200),
  ]);
  if (assetError) throw assetError;
  if (ticketError) throw ticketError;
  return <div className="app-page mx-auto w-full max-w-6xl space-y-6 p-4 pb-20 sm:p-6"><header><h1 className="text-2xl font-semibold tracking-tight">Sarpras & Inventaris</h1><p className="mt-2 text-sm text-muted-foreground">Assignment tim membatasi antrean; bukti disimpan privat melalui Google Drive.</p></header><FacilityWorkspace teams={teams} assets={assets ?? []} tickets={tickets ?? []} canManageAssets={canManageAssets} requireTeamScope={requireTeamScope} /></div>;
}
