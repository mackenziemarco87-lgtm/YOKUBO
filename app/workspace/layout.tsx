import type { ReactNode } from "react";
import { WorkspaceNavigation } from "./workspace-navigation";

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return (
    <div className="platform-shell">
      <WorkspaceNavigation />
      <div className="platform-main">{children}</div>
    </div>
  );
}

