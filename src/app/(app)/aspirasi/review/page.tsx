import { requireRole } from "@/lib/auth/guards";
import { hasAnyRole } from "@/lib/auth/role-utils";
import { getAnonymousFeedbackQueueAction } from "@/modules/feedback/actions";
import FeedbackReviewWorkspace from "@/modules/feedback/feedback-review-workspace";

export const dynamic = "force-dynamic";

export default async function AnonymousFeedbackReviewPage() {
  const user = await requireRole(["pengurus", "koordinator"]);
  const rows = await getAnonymousFeedbackQueueAction();
  return <FeedbackReviewWorkspace rows={rows} canUseAi={hasAnyRole(user, ["pengurus"])} />;
}