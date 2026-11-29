// PROTOTYPE — feed writes and test triggers for the Notification Feed
// prototype. Branch prototype/notification-feed only. Never merge.
import type { Route } from "./+types/api.notifications-prototype";
import { requireUserId } from "~/lib/access.server";

export async function action({ request }: Route.ActionArgs) {
  const k = await import("~/lib/knock.prototype.server");
  const userId = await requireUserId(request);
  const form = await request.formData();
  const intent = String(form.get("intent"));
  try {
    if (intent === "trigger-discussion-reply") return { ok: true, result: await k.triggerDiscussionReply(userId) };
    if (intent === "trigger-new-enrollment") return { ok: true, result: await k.triggerNewEnrollment(userId) };
    if (intent === "seed-100") return { ok: true, result: await k.seedReplies(userId, 100) };
    if (intent === "all-seen") return { ok: true, result: await k.markAllForUser(userId, "seen") };
    if (intent === "all-read") return { ok: true, result: await k.markAllForUser(userId, "read") };
    const ids = String(form.get("ids") ?? "").split(",").filter(Boolean);
    return { ok: true, result: await k.markMessages(userId, intent as import("~/lib/knock.prototype.server").FeedOp, ids) };
  } catch (e) {
    return { ok: false, result: e instanceof Error ? e.message : String(e) };
  }
}
