import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export default async function WorkspaceAccessLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  const { data: workspaces, error } = await supabase.rpc("list_my_sandbox_workspaces");
  if (error) throw new Error("Unable to check workspace access");
  const workspace = workspaces?.find((item: { id: string }) => item.id === id);
  if (workspace && !workspace.access_allowed) redirect("/workspace");
  return children;
}

