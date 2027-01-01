"use client";

import Link from "next/link";
import { useState } from "react";
import { usePathname } from "next/navigation";

const iconPaths: Record<string, string> = {
  "Workspaces": "M3 4h7v7H3z M14 4h7v7h-7z M3 15h7v5H3z M14 15h7v5h-7z",
  "Hotel demo": "M4 21V5l8-3 8 3v16 M2 21h20 M8 8h1 M15 8h1 M8 12h1 M15 12h1 M10 21v-5h4v5",
  "AI agents": "M12 3v3 M9 3h6 M5 9a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3z M3 11v4 M21 11v4 M9 12h.01 M15 12h.01 M9 16h6",
  "Test agents": "M4 4h16v13H9l-5 4z M9 8l6 3-6 3z",
  "Deploy": "M5 19l3-7 8-8 4 4-8 8z M8 12l4 4 M15 5l4 4 M5 19l-2 2 M15 15l4 1 2-2-3-2 M9 9L8 5l2-2 2 3",
  "Branding": "M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 1.5-3.3 1.7 1.7 0 0 1 1.3-2.7H18a3 3 0 0 0 3-3 9 9 0 0 0-9-9z M7.5 11h.01 M10 7.5h.01 M15 7.5h.01 M18 11h.01",
  "Conversations": "M4 4h16v13H9l-5 4z M8 9h8 M8 13h5",
  "Tasks": "M9 5h11 M9 12h11 M9 19h11 M3 5l1 1 2-2 M3 12l1 1 2-2 M3 19l1 1 2-2",
  "Performance": "M3 20h18 M5 16v-4 M10 16V8 M15 16v-6 M20 16V4",
  "Integrations": "M8 3v5 M16 3v5 M5 8h14v2a7 7 0 0 1-7 7v4 M9 21h6",
  "Plans & billing": "M3 6h18v12H3z M3 10h18 M7 15h4",
  "Usage": "M4 20V4 M4 20h16 M8 16v-5 M12 16V7 M16 16v-3 M20 16V5",
  "Admin dashboard": "M4 4h16v16H4z M4 9h16 M9 9v11 M12 13h5 M12 16h5",
  "Team": "M16 20v-1a4 4 0 0 0-8 0v1 M12 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M17 6a3 3 0 0 1 0 6 M19 15a4 4 0 0 1 2 4v1",
  "Affiliates": "M8 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M16 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M2 20v-1a5 5 0 0 1 7-4.6 M22 20v-1a5 5 0 0 0-7-4.6 M9 17l3 2 3-2",
  "AI connections": "M9 3v6 M15 3v6 M6 9h12v2a6 6 0 0 1-6 6v4 M9 21h6",
  "Settings": "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M10 2h4l.45 2.2 1.65.7 1.88-1.23 2.83 2.83-1.23 1.88.7 1.65L22 10v4l-2.2.45-.7 1.65 1.23 1.88-2.83 2.83-1.88-1.23-1.65.7L14 22h-4l-.45-2.2-1.65-.7-1.88 1.23-2.83-2.83 1.23-1.88-.7-1.65L2 14v-4l2.2-.45.7-1.65L3.67 6.02 6.5 3.19l1.88 1.23 1.65-.7z",
  "Tutorials": "M2 9l10-5 10 5-10 5z M6 11v5c3 3 9 3 12 0v-5 M22 9v6",
  "Feedback": "M4 4h16v13H9l-5 4z M12 7v4 M12 14h.01",
  "Support": "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M5.6 5.6l3.5 3.5 M14.9 14.9l3.5 3.5 M18.4 5.6l-3.5 3.5 M9.1 14.9l-3.5 3.5",
  "Overview": "M3 4h7v7H3z M14 4h7v7h-7z M3 15h7v5H3z M14 15h7v5h-7z",
  "Notifications": "M5 17h14l-2-3V9a5 5 0 0 0-10 0v5z M10 20h4",
  "Messages": "M4 4h16v13H9l-5 4z M8 9h8 M8 13h5",
  "Daily figures": "M4 20h16 M6 16v-4 M10 16V7 M14 16v-6 M18 16V4",
  "Requests": "M5 4h14v16H5z M8 8h8 M8 12h8 M8 16h5",
  "Housekeeping": "M4 18l7-7 4 4-7 7z M11 11l4-7 M14 5l5 3 M16 3l5 3",
  "Front desk": "M4 21V5l8-3 8 3v16 M2 21h20 M10 21v-5h4v5 M8 8h1 M15 8h1",
  "Maintenance": "M14 6a5 5 0 0 0-6 6l-5 5 4 4 5-5a5 5 0 0 0 6-6l-3 3-3-3z",
  "Reports": "M5 3h10l4 4v14H5z M15 3v5h4 M8 17v-3 M12 17v-6 M16 17v-4",
  "Guest experience": "M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9z",
  "Hotel details": "M4 21V5l8-3 8 3v16 M2 21h20 M10 21v-5h4v5 M8 8h1 M15 8h1",
};

function MenuToggleIcon({ open }: { open: boolean }) {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" focusable="false"><path d={open ? "M5 5l14 14M19 5L5 19" : "M4 6h16M4 12h16M4 18h16"} /></svg>;
}

function MenuIcon({ name }: { name: string }) {
  return <span className="platform-nav-symbol" aria-hidden="true"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" focusable="false"><path d={iconPaths[name] || iconPaths.Workspaces} /></svg></span>;
}

const sections: Array<{ label: string; items: Array<{ name: string; description: string; href?: string }> }> = [
  { label: "YOUR WORKSPACE", items: [
    { name: "Workspaces", description: "Your workspaces and teams", href: "/workspace" },
    { name: "Hotel demo", description: "Explore sample operations", href: "/index.html" },
  ] },
  { label: "BUILD", items: [
    { name: "AI agents", description: "Build and test assistants", href: "/workspace" },
    { name: "Test agents", description: "Try conversations", href: "/workspace" },
    { name: "Deploy", description: "Website chat sandbox", href: "/workspace" },
    { name: "Branding", description: "Website chat appearance", href: "/workspace" },
  ] },
  { label: "OPERATE", items: [
    { name: "Conversations", description: "Sandbox chat history", href: "/workspace" },
    { name: "Tasks", description: "Choose a hotel to view work", href: "/workspace" },
    { name: "Performance", description: "Sandbox chat insights", href: "/workspace" },
    { name: "Integrations", description: "Messaging and tools", href: "/workspace" },
  ] },
  { label: "ACCOUNT", items: [
    { name: "Plans & billing", description: "View your test plan", href: "/plans" },
    { name: "Usage", description: "View AI test credits", href: "/plans#ai-credits" },
    { name: "Team", description: "Choose a workspace to manage teammates", href: "/workspace" },
    { name: "Affiliates", description: "Partner referrals", href: "/workspace/affiliates" },
    { name: "AI connections", description: "AI provider status", href: "/workspace/ai-connections" },
    { name: "Settings", description: "Account preferences", href: "/workspace/settings" },
  ] },
  { label: "HELP", items: [
    { name: "Tutorials", description: "Guides and videos", href: "/workspace/tutorials" },
    { name: "Feedback", description: "Share your ideas", href: "/workspace/feedback" },
    { name: "Support", description: "Get help", href: "/workspace/support" },
  ] },
];

export function WorkspaceNavigation({ isPlatformAdmin = false }: { isPlatformAdmin?: boolean }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const workspaceId = pathname.match(/^\/workspace\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\/|$)/i)?.[1];
  const hotelPath = workspaceId ? `/workspace/${workspaceId}` : null;
  if (hotelPath && pathname === `${hotelPath}/maintenance`) return (<>
    <button className="platform-menu-toggle" type="button" aria-expanded={open} aria-controls="maintenance-sidebar" onClick={() => setOpen(!open)}><MenuToggleIcon open={open} />{open ? "Close menu" : "Menu"}</button>
    <aside id="maintenance-sidebar" className={`platform-sidebar${open ? " is-open" : ""}`} aria-label="Maintenance navigation">
      <Link href="/workspace" className="platform-sidebar-brand"><span>y</span> YOKUBO</Link>
      <nav className="platform-hotel-menu"><p>YOUR HOTEL</p><Link className="platform-hotel-link" href="/workspace">← All workspaces</Link><Link className="platform-hotel-link" href={`${hotelPath}/maintenance#tasks`}><MenuIcon name="Tasks" /> Tasks</Link><Link className="platform-hotel-link" href={`${hotelPath}/maintenance#task-notifications`}><MenuIcon name="Notifications" /> Notifications</Link><Link className="platform-hotel-link" href={`${hotelPath}/maintenance#team-messages`}><MenuIcon name="Messages" /> Messages</Link><Link className="platform-hotel-link is-active" href={`${hotelPath}/maintenance#maintenance`}><MenuIcon name="Maintenance" /> Maintenance</Link></nav>
    </aside>
  </>);
  return (
    <>
      <button className="platform-menu-toggle" type="button" aria-expanded={open} aria-controls="platform-sidebar" onClick={() => setOpen(!open)}>
        <MenuToggleIcon open={open} />{open ? "Close menu" : "Menu"}
      </button>
      <aside id="platform-sidebar" className={`platform-sidebar${open ? " is-open" : ""}`} aria-label="YOKUBO navigation">
        <Link href="/workspace" className="platform-sidebar-brand" onClick={() => setOpen(false)}><span>y</span> YOKUBO</Link>
        <p className="platform-sidebar-caption">YOUR CREATOR WORKSPACE</p>
        <nav aria-label="Platform menu">
          {isPlatformAdmin && <div className="platform-nav-section"><h2>ADMIN</h2><Link className="platform-nav-item" href="/admin/subscriptions" onClick={() => setOpen(false)}><MenuIcon name="Admin dashboard" /><span><strong>Admin dashboard</strong><small>View test subscriptions</small></span></Link></div>}
          {hotelPath && !pathname.includes(`${hotelPath}/agents`) && !pathname.endsWith("/deploy") && !pathname.endsWith("/demos") && !pathname.endsWith("/conversations") && !pathname.endsWith("/integrations") && <div className="platform-hotel-menu">
            <p>THIS HOTEL</p>
            <Link href={hotelPath} className={`platform-hotel-link${pathname === hotelPath ? " is-active" : ""}`} onClick={() => setOpen(false)}><MenuIcon name="Overview" /> Overview</Link>
            <Link href={`${hotelPath}#tasks`} className="platform-hotel-link" onClick={() => setOpen(false)}><MenuIcon name="Tasks" /> Tasks</Link>
            <Link href={`${hotelPath}#task-notifications`} className="platform-hotel-link" onClick={() => setOpen(false)}><MenuIcon name="Notifications" /> Notifications</Link>
            <Link href={`${hotelPath}#team-messages`} className="platform-hotel-link" onClick={() => setOpen(false)}><MenuIcon name="Messages" /> Messages</Link>
            <Link href={`${hotelPath}#daily-figures`} className="platform-hotel-link" onClick={() => setOpen(false)}><MenuIcon name="Daily figures" /> Daily figures</Link>
            <Link href={`${hotelPath}#hotel-requests`} className="platform-hotel-link" onClick={() => setOpen(false)}><MenuIcon name="Requests" /> Requests</Link>
            <Link href={`${hotelPath}#housekeeping`} className="platform-hotel-link" onClick={() => setOpen(false)}><MenuIcon name="Housekeeping" /> Housekeeping</Link>
            <Link href={`${hotelPath}#front-desk`} className="platform-hotel-link" onClick={() => setOpen(false)}><MenuIcon name="Front desk" /> Front desk</Link>
            <Link href={`${hotelPath}#maintenance`} className="platform-hotel-link" onClick={() => setOpen(false)}><MenuIcon name="Maintenance" /> Maintenance</Link>
            <Link href={`${hotelPath}#reports`} className="platform-hotel-link" onClick={() => setOpen(false)}><MenuIcon name="Reports" /> Reports</Link>
            <Link href={`${hotelPath}#team`} className="platform-hotel-link" onClick={() => setOpen(false)}><MenuIcon name="Team" /> Team</Link>
            <Link href={`${hotelPath}#guest-experience`} className="platform-hotel-link" onClick={() => setOpen(false)}><MenuIcon name="Guest experience" /> Guest experience</Link>
            <Link href={`${hotelPath}#hotel-details`} className="platform-hotel-link" onClick={() => setOpen(false)}><MenuIcon name="Hotel details" /> Hotel details</Link>
            <Link href={`${hotelPath}/agents`} className={`platform-hotel-link${pathname === `${hotelPath}/agents` ? " is-active" : ""}`} onClick={() => setOpen(false)}><MenuIcon name="AI agents" /> AI agents</Link>
          </div>}
          {sections.map((section) => <div className="platform-nav-section" key={section.label}>
            <h2>{section.label}</h2>
            {section.items.map((item) => item.href ? (
              <Link className={`platform-nav-item${(item.name === "Workspaces" && pathname === "/workspace") || (item.name === "AI agents" && pathname.endsWith("/agents")) || (item.name === "Test agents" && pathname.endsWith("/demos")) || (item.name === "Conversations" && pathname.endsWith("/conversations")) || (item.name === "Integrations" && pathname.endsWith("/integrations")) || (item.name === "Performance" && pathname.endsWith("/performance")) || (item.name === "Branding" && pathname.endsWith("/branding")) ? " is-active" : ""}`} href={item.name === "AI agents" && hotelPath ? `${hotelPath}/agents` : item.name === "Test agents" && hotelPath ? `${hotelPath}/demos` : item.name === "Deploy" && hotelPath ? `${hotelPath}/deploy` : item.name === "Conversations" && hotelPath ? `${hotelPath}/conversations` : item.name === "Integrations" && hotelPath ? `${hotelPath}/integrations` : item.name === "Performance" && hotelPath ? `${hotelPath}/performance` : item.name === "Branding" && hotelPath ? `${hotelPath}/branding` : item.name === "Team" && hotelPath ? `${hotelPath}#team` : item.name === "Tasks" && hotelPath ? `${hotelPath}#tasks` : item.href} key={item.name} onClick={() => setOpen(false)}>
                <MenuIcon name={item.name} /><span><strong>{item.name}</strong><small>{item.description}</small></span>
              </Link>
            ) : (
              <div className="platform-nav-item platform-nav-upcoming" key={item.name}>
                <MenuIcon name={item.name} /><span><strong>{item.name}</strong><small>{item.description}</small></span><span className="platform-soon">Soon</span>
              </div>
            ))}
          </div>)}
        </nav>
        <div className="platform-credits"><strong>AI credits</strong><p>See your AI test credit allowance.</p><Link href="/plans#ai-credits">View test credits →</Link></div>
      </aside>
    </>
  );
}
