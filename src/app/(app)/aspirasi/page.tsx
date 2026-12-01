import AnonymousFeedbackForm from "@/modules/feedback/anonymous-feedback-form";
import { requireRole } from "@/lib/auth/guards";

export const dynamic = "force-dynamic";

export default async function AnonymousFeedbackPage() {
  await requireRole(["santri", "koordinator", "pengurus", "yayasan", "super_admin"]);
  return <AnonymousFeedbackForm />;
}