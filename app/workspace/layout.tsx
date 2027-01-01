import type { ReactNode } from "react";
import { WorkspaceNavigation } from "./workspace-navigation";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { error } = user ? await supabase.rpc("admin_test_subscriptions") : { error: true };
  return (
    <div className="platform-shell">
      <WorkspaceNavigation isPlatformAdmin={Boolean(user && !error)} />
      <div className="platform-main">{children}</div>
    </div>
  );
}
