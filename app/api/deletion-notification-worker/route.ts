import { processSandboxDeletionNotification } from "@/lib/deletion-notification-server";
import { createClient } from "@supabase/supabase-js";
import { runNotificationJob } from "@/lib/notification-job.mjs";
import { handleNotificationSchedule } from "@/lib/notification-scheduler.mjs";

export const runtime = "nodejs";
export async function GET(request: Request) {
  const result = await handleNotificationSchedule({
    authorization: request.headers.get("authorization"),
    runProduction: () => runNotificationJob({ createClient }),
    runSandbox: () => processSandboxDeletionNotification(),
  });
  return new Response(result.body, { status: result.status });
}
