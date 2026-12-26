import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { hasAccessibleWorkspace } from "@/lib/workspace-access.mjs";

export default async function WorkspaceAccessLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const functionName = process.env.VERCEL_ENV === "production" ? "list_my_live_workspaces" : "list_my_sandbox_workspaces";
  const { data: workspaces, error } = await supabase.rpc(functionName);
  if (error) throw new Error("Unable to check workspace access");
  if (!hasAccessibleWorkspace(workspaces, id)) redirect("/workspace");
  return children;
}

