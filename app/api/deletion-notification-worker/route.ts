import { timingSafeEqual } from "node:crypto";
import { processSandboxDeletionNotification } from "@/lib/deletion-notification-server";
import { createClient } from "@supabase/supabase-js";
import { runNotificationJob } from "@/lib/notification-job.mjs";

export const runtime = "nodejs";
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const supplied = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret ?? ""}`;
  const a = Buffer.from(supplied), b = Buffer.from(expected);
  if (!secret || a.length !== b.length || !timingSafeEqual(a, b)) return new Response("Unauthorized", { status: 401 });
  if (process.env.VERCEL_ENV === "production") {
    try {
      const result = await runNotificationJob({ createClient });
      return new Response(["disabled", "verified", "idle", "batch_complete"].includes(result.state) ? "OK" : "Unavailable", { status: ["disabled", "verified", "idle", "batch_complete"].includes(result.state) ? 200 : 503 });
    } catch { return new Response("Temporary error", { status: 503 }); }
  }
  if (process.env.VERCEL_ENV !== "preview" || process.env.VERCEL_GIT_COMMIT_REF !== "codex/admin-subscription-filters") return new Response("Unavailable", { status: 503 });
  try {
    for (let i = 0; i < 10; i++) {
      const result = await processSandboxDeletionNotification();
      if (result.state === "idle") break;
      if (result.state === "not_configured" || result.state === "authorization_unavailable" || result.state === "lease_lost") return new Response("Unavailable", { status: 503 });
    }
    return new Response("OK", { status: 200 });
  } catch { return new Response("Temporary error", { status: 503 }); }
}
