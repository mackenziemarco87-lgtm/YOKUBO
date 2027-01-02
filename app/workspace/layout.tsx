import type { ReactNode } from "react";
import { WorkspaceNavigation } from "./workspace-navigation";
import { createClient } from "@/lib/supabase/server";
import { workspaceExperienceMode } from "@/lib/workspace-experience.mjs";

export const dynamic = "force-dynamic";

export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const isProduction = process.env.VERCEL_ENV === "production";
  const experienceMode = workspaceExperienceMode();
  const adminResult = user ? await supabase.rpc(isProduction ? "is_platform_admin" : "admin_test_subscriptions") : { data: null, error: true };
  const isAdmin = Boolean(user && !adminResult.error && (isProduction ? adminResult.data === true : true));
  const experienceResult = user && experienceMode ? await supabase.rpc(experienceMode === "live" ? "list_my_live_workspace_experiences" : "list_my_sandbox_workspace_experiences") : { data: null, error: null };
  const experiences: Record<string, "hotel" | "business"> = {};
  if (!experienceResult.error && Array.isArray(experienceResult.data)) {
    for (const row of experienceResult.data) {
      if (row && typeof row.workspace_id === "string" && (row.experience === "hotel" || row.experience === "business")) experiences[row.workspace_id] = row.experience;
    }
  }
  return (
    <div className="platform-shell">
      <WorkspaceNavigation isPlatformAdmin={isAdmin} productionMode={isProduction} enforceExperiences={Boolean(experienceMode)} workspaceExperiences={experiences} />
      <div className="platform-main">{children}</div>
    </div>
  );
}


